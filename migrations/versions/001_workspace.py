"""Initial workspace schema. Also adopts local databases created on first run."""
from alembic import op
import sqlalchemy as sa
revision='001_workspace'
down_revision=None
branch_labels=None
depends_on=None

def upgrade():
    tables=set(sa.inspect(op.get_bind()).get_table_names())
    if 'users' not in tables:
        op.create_table('users',sa.Column('id',sa.Integer,primary_key=True),sa.Column('email',sa.String(254),nullable=False,unique=True),sa.Column('password',sa.Text,nullable=False),sa.Column('version',sa.Integer,nullable=False))
    if 'datasets' not in tables:
        op.create_table('datasets',sa.Column('id',sa.Integer,primary_key=True),sa.Column('owner',sa.Integer,sa.ForeignKey('users.id'),nullable=False),sa.Column('name',sa.String(255),nullable=False),sa.Column('snapshot',sa.Text,nullable=False),sa.Column('revision',sa.Integer,nullable=False))
        op.create_index('ix_datasets_owner','datasets',['owner'])
    if 'events' not in tables:
        op.create_table('events',sa.Column('id',sa.Integer,primary_key=True),sa.Column('dataset',sa.Integer,sa.ForeignKey('datasets.id')),sa.Column('kind',sa.String(32)),sa.Column('payload',sa.Text))
        op.create_index('ix_events_dataset','events',['dataset'])

def downgrade():
    for table in ['events','datasets','users']: op.drop_table(table)
