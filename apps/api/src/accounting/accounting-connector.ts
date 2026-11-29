/** Future server adapters must verify identity, read consent and audit before transport.
 * No adapter is registered, no route or credentials exist, and no transport is called. */
export type AccountingSystem='ounce'|'pejvak';
export type ApprovedAccountingContext=Readonly<{ownerId:string;approvalId:string}>;
export type InventoryQuery=Readonly<{itemCode?:string;limit?:number}>;
export type InventoryReadResult={status:'not_configured';system:AccountingSystem}|{status:'available';system:AccountingSystem;sourceReference:string;items:ReadonlyArray<{code:string;label:string;quantity:string;unit:string}>};
export interface ReadonlyAccountingConnector{readonly system:AccountingSystem;readonly mode:'read-only';readInventory(context:ApprovedAccountingContext,query:InventoryQuery):Promise<InventoryReadResult>}
export class UnconfiguredAccountingConnector implements ReadonlyAccountingConnector{
 readonly mode='read-only' as const;
 constructor(readonly system:AccountingSystem){}
 async readInventory(_context:ApprovedAccountingContext,_query:InventoryQuery):Promise<InventoryReadResult>{return {status:'not_configured',system:this.system};}
}
