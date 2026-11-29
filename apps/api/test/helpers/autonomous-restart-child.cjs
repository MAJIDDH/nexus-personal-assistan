// Invoked only by the disposable PostgreSQL test; credentials travel over stdin, never argv/logs.
require('ts-node/register');
require('reflect-metadata');
const {Pool}=require('pg');
const {PostgresRunStore}=require('../../src/agent/autonomous-store');
const {AgentToolRegistry}=require('../../src/agent/autonomous-tools');
const {AutonomousRunService,SyntheticRunPlanner}=require('../../src/agent/autonomous-run');
let input='';process.stdin.on('data',chunk=>input+=chunk);process.stdin.on('end',async()=>{
 let pool;try{const value=JSON.parse(input);if(value.connection.database!=='agent_test'||value.connection.host!=='127.0.0.1')throw Error();pool=new Pool(value.connection);const db={query:(sql,args)=>pool.query(sql,args),transaction:async work=>{const c=await pool.connect();try{await c.query('BEGIN');const result=await work(c);await c.query('COMMIT');return result}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}};const registry=new AgentToolRegistry({list(){throw Error('disabled')}},{context(){throw Error('disabled')}});const executor=new AutonomousRunService(new PostgresRunStore(db),registry,new SyntheticRunPlanner());await executor.control(value.scope,value.id,'resume');const result=await executor.advance(value.scope,value.id);process.stdout.write(JSON.stringify({id:result.id,state:result.state,steps:result.steps,evidenceCount:result.observations.length}));}
 catch{process.stderr.write('Synthetic child restart verification failed');process.exitCode=1}finally{if(pool)await pool.end();}
});
