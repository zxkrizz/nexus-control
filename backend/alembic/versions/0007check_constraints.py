"""check constraints

Revision ID: 0007check
Revises: a1efc9e247d8
Create Date: 2026-12-10 21:00:00
"""
from alembic import op

revision = "0007check"
down_revision = "a1efc9e247d8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("alert_rules") as batch:
        batch.create_check_constraint("ck_alert_threshold", "threshold >= 0")
    with op.batch_alter_table("maintenance_windows") as batch:
        batch.create_check_constraint("ck_window_order", "ends_at >= starts_at")


def downgrade() -> None:
    with op.batch_alter_table("alert_rules") as batch:
        batch.drop_constraint("ck_alert_threshold", type="check")
    with op.batch_alter_table("maintenance_windows") as batch:
        batch.drop_constraint("ck_window_order", type="check")
