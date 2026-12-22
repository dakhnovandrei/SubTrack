import os
from datetime import UTC, datetime, timedelta

import sqlalchemy as sa
from alembic import op

revision = "002"
down_revision = "001"


def upgrade():
    op.add_column("users", sa.Column("demo_until", sa.DateTime(timezone=True)))
    op.create_index("ix_users_demo_until", "users", ["demo_until"])
    # Old demo accounts had both a reserved address and an unusable password.
    deadline = datetime.now(UTC) + timedelta(
        hours=max(1, int(os.getenv("DEMO_TTL_HOURS", "24")))
    )
    op.execute(
        sa.table(
            "users",
            sa.column("demo_until", sa.DateTime(timezone=True)),
            sa.column("email"),
            sa.column("password"),
        )
        .update()
        .where(sa.column("email").like("%@demo.invalid"), sa.column("password") == "!")
        .values(demo_until=deadline)
    )
    op.create_table(
        "account_links",
        sa.Column("email", sa.String(), primary_key=True),
        sa.Column("digest", sa.String(64), nullable=False, unique=True),
        sa.Column("action", sa.String(), nullable=False),
        sa.Column("created", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_account_links_expires", "account_links", ["expires"])


def downgrade():
    op.drop_table("account_links")
    op.drop_index("ix_users_demo_until", table_name="users")
    op.drop_column("users", "demo_until")
