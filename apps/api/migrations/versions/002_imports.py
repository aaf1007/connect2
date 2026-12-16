"""Track confirmed PDF pages and short-lived retry receipts."""

from alembic import op
from sqlalchemy import text

revision = "002_imports"
down_revision = "001_facts"


def upgrade() -> None:
    op.execute("""
        ALTER TABLE career.facts
        DROP CONSTRAINT facts_source_kind_check,
        ADD COLUMN source_page integer,
        ADD CONSTRAINT facts_origin_check CHECK (
          (source_kind='manual' AND source_page IS NULL) OR
          (source_kind='resume' AND source_page IS NOT NULL AND source_page BETWEEN 1 AND 10)
        )
    """)
    op.execute("""
        CREATE TABLE career.import_receipts (
            owner_id uuid NOT NULL,
            review_id uuid NOT NULL,
            expires_at bigint NOT NULL,
            PRIMARY KEY(owner_id,review_id)
        )
    """)
    op.execute("REVOKE ALL ON career.import_receipts FROM PUBLIC, anon, authenticated")
    op.execute(
        "GRANT SELECT,INSERT,DELETE ON career.import_receipts TO connect2_runtime"
    )


def downgrade() -> None:
    if op.get_bind().scalar(
        text("SELECT 1 FROM career.facts WHERE source_kind='resume' LIMIT 1")
    ):
        raise RuntimeError("Preserve imported facts before downgrading")
    op.execute("DROP TABLE career.import_receipts")
    op.execute("""
        ALTER TABLE career.facts DROP CONSTRAINT facts_origin_check, DROP COLUMN source_page,
        ADD CONSTRAINT facts_source_kind_check CHECK (source_kind='manual')
    """)
