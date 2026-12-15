from alembic import context

connection = context.config.attributes["connection"]
connection.exec_driver_sql("CREATE SCHEMA IF NOT EXISTS career")
context.configure(connection=connection, version_table_schema="career")
with context.begin_transaction():
    context.run_migrations()
