from alembic import context
import os
from pathlib import Path
from sqlalchemy import create_engine
path=Path(os.getenv('INSIGHTFLOW_HOME','runtime'))
path.mkdir(exist_ok=True,parents=True)
url=os.getenv('DATABASE_URL','sqlite:///'+str(path/'workspace.db'))
if context.is_offline_mode():
    context.configure(url=url,literal_binds=True)
    with context.begin_transaction(): context.run_migrations()
else:
    with create_engine(url).begin() as connection:
        context.configure(connection=connection)
        context.run_migrations()
