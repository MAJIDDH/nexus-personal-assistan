describe('synthetic gateway benchmark records',()=>{
 it('records software outcomes separately from human model quality',()=>{
  const {benchmarkSummary}=require('./gateway-benchmark');
  const result=benchmarkSummary([{modelId:'fake/a',caseId:1,status:'ok',latencyMs:100,inputTokens:10,outputTokens:4,estimatedMicroUsd:'0',qualityScore:3,contextPreserved:true},{modelId:'fake/a',caseId:2,status:'timeout',latencyMs:30000,inputTokens:null,outputTokens:null,estimatedMicroUsd:null,qualityScore:null,contextPreserved:null}]);
  expect(result['fake/a']).toMatchObject({attempts:2,delivered:1,timeouts:1,qualityRated:1,meanQuality:3,unknownCosts:1,contextRated:1,contextPassed:1});
 });
 it('rejects duplicates, invalid cases and secret-bearing metadata fields',()=>{
  const {benchmarkSummary}=require('./gateway-benchmark');const r={modelId:'fake/a',caseId:1,status:'ok',latencyMs:100,inputTokens:1,outputTokens:1,estimatedMicroUsd:'0',qualityScore:null,contextPreserved:null};
  expect(()=>benchmarkSummary([r,r])).toThrow();expect(()=>benchmarkSummary([{...r,apiKey:'synthetic-secret'}])).toThrow();expect(()=>benchmarkSummary([{...r,caseId:61}])).toThrow();
 });
});
