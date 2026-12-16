"""Bounded, short-lived PDF reader. No application state in the child."""

import json
import subprocess
import sys
import threading
from io import BytesIO
from pathlib import Path

TIMEOUT = 10
MEMORY = 384 * 1024 * 1024
MAX_TEXT = 100_000
slot = threading.Lock()


class InvalidPDF(ValueError):
    pass


class ParserBusy(RuntimeError):
    pass


def read_pages(content: bytes) -> list[str]:
    if not slot.acquire(blocking=False):
        raise ParserBusy
    try:
        result = subprocess.run(
            [sys.executable, "-I", str(Path(__file__).resolve())],
            check=False,
            input=content,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            env={},
            timeout=TIMEOUT,
        )
        if result.returncode:
            raise ParserBusy
        pages = json.loads(result.stdout)
        if isinstance(pages, str):
            raise InvalidPDF(pages)
        return list(pages)
    except (subprocess.TimeoutExpired, OSError, json.JSONDecodeError) as exc:
        raise ParserBusy from exc
    finally:
        slot.release()


def limit_memory() -> None:
    import resource

    if sys.platform == "darwin":
        # Darwin rejects small address-space limits. Check resident bytes instead.
        import signal

        def check(*args: object) -> None:
            if resource.getrusage(resource.RUSAGE_SELF).ru_maxrss > MEMORY:
                sys.exit(1)

        signal.signal(signal.SIGALRM, check)
        signal.setitimer(signal.ITIMER_REAL, 0.05, 0.05)
    else:
        resource.setrlimit(resource.RLIMIT_AS, (MEMORY, MEMORY))


def extract() -> list[str] | str:
    from pypdf import PdfReader

    try:
        reader = PdfReader(BytesIO(sys.stdin.buffer.read()), strict=True, password=None)
        if reader.is_encrypted:
            return "Choose a PDF that is not encrypted."
        if len(reader.pages) > 10:
            return "Choose a résumé with at most 10 pages."
        pages = []
        remaining = MAX_TEXT
        for page in reader.pages:
            text = page.extract_text().replace("\x00", "").strip()
            remaining -= len(text)
            if remaining < 0:
                return "This file contains too much text. Choose a shorter PDF."
            pages.append(text)
        if not any(pages):
            return "Choose a PDF with selectable text or add entries manually."
        return pages
    except MemoryError:
        sys.exit(1)
    except Exception:  # noqa: BLE001 - suppress parser diagnostics at the isolated worker boundary
        return "This PDF appears damaged. Export a new copy and try again."


if __name__ == "__main__":
    limit_memory()
    result = extract()
    if sys.platform == "darwin":
        import signal

        signal.setitimer(signal.ITIMER_REAL, 0)
    print(json.dumps(result))
