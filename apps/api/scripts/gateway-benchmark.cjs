// Offline summary only: never opens sockets, reads dotenv, or calls a model.
require('ts-node').register({project:require('path').resolve(__dirname,'../tsconfig.json'),transpileOnly:true});
const {benchmarkSummary}=require('../src/ai/gateway-benchmark');
const fs=require('fs');
try{
 const file=process.argv[2];if(!file)throw Error('Usage: node scripts/gateway-benchmark.cjs <synthetic-results.jsonl>');
 const stat=fs.statSync(file);if(stat.size>2000000)throw Error('Benchmark input too large');
 const rows=fs.readFileSync(file,'utf8').split(/\r?\n/).filter(s=>s.trim()).map(s=>JSON.parse(s));
 console.log(JSON.stringify(benchmarkSummary(rows),null,2));
}catch{console.error('Invalid benchmark input; use synthetic result records only.');process.exitCode=1;}
