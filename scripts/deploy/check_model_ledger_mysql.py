#!/usr/bin/env python3
"""Run directly from repo root. Isolated temporary MySQL, no external requests."""
import subprocess as sp,os,secrets,time,sys
env=os.environ.copy()
env['MYSQL_ROOT_PASSWORD']=secrets.token_hex(24)
env['MYSQL_PWD']=env['MYSQL_ROOT_PASSWORD']
env['VX_LEDGER_PASSWORD']=secrets.token_hex(24)
def run(*args,**opts):return sp.check_output(args,env=env,**opts).decode().strip()
cid=run('docker','run','-d','--rm','--memory=512m','--cpus=1','-p','127.0.0.1::3306','-e','MYSQL_ROOT_PASSWORD','mysql:8.0.44')
try:
 def sql(data):return run('docker','exec','-i','-e','MYSQL_PWD',cid,'mysql','--protocol=TCP','-h127.0.0.1','-uroot',input=data.encode(),stderr=sp.DEVNULL)
 # The image runs a temporary socket-only server before the final TCP listener.
 for i in range(90):
  try:sql('SELECT 1');break
  except Exception:time.sleep(1)
 else:raise RuntimeError('Isolated MySQL did not become ready')
 port=run('docker','port',cid,'3306/tcp').split(':')[-1]
 sql("CREATE DATABASE ledger_test; USE ledger_test;"+open('apps/api/src/main/resources/db/migration/V27__openrouter_admission.sql').read()+" CREATE USER 'quota_fixture'@'%' IDENTIFIED BY '"+env['VX_LEDGER_PASSWORD']+"'; GRANT SELECT,UPDATE ON ledger_test.agent_model_budget TO 'quota_fixture'@'%';")
 env['VX_LEDGER_PORT']=port
 sys.exit(sp.call(['./mvnw','-o','-Dtest=ModelLedgerMySqlIT','test'],cwd='apps/api',env=env))
finally:sp.run(['docker','stop',cid],stdout=sp.DEVNULL)
