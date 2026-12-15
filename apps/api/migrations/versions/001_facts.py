"""Store manually confirmed career facts in a private schema."""

from alembic import op

revision = "001_facts"
down_revision = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE career.facts (
            owner_id uuid NOT NULL,
            id uuid NOT NULL,
            kind text NOT NULL CHECK (kind IN ('role','achievement','skill','education')),
            details jsonb NOT NULL,
            role_id uuid,
            source_kind text NOT NULL DEFAULT 'manual' CHECK (source_kind = 'manual'),
            source_note text,
            version integer NOT NULL DEFAULT 1 CHECK (version > 0),
            PRIMARY KEY (owner_id, id),
            CHECK ((kind = 'achievement') = (role_id IS NOT NULL)),
            FOREIGN KEY (owner_id, role_id) REFERENCES career.facts(owner_id, id)
                ON DELETE RESTRICT
        )
    """)
    op.execute("CREATE ROLE connect2_runtime NOLOGIN")
    op.execute("REVOKE ALL ON SCHEMA career FROM PUBLIC, anon, authenticated")
    op.execute("REVOKE ALL ON career.facts FROM PUBLIC, anon, authenticated")
    op.execute("GRANT USAGE ON SCHEMA career TO connect2_runtime")
    op.execute(
        "GRANT SELECT, INSERT, UPDATE, DELETE ON career.facts TO connect2_runtime"
    )


def downgrade() -> None:
    op.execute("DROP TABLE career.facts")
    op.execute("REVOKE USAGE ON SCHEMA career FROM connect2_runtime")
    op.execute("DROP ROLE connect2_runtime")
