import { computed, onScopeDispose, ref, type InjectionKey } from "vue";
import {createId} from "@maomaoxiezuo/shared";
import {ContinuityStateDraftSchema,type ContinuityStateDraft,type ContinuityStateTaskInput,type LongWorkspaceIndexSnapshot,type ModelSettings} from "@maomaoxiezuo/contracts/renderer";
import type {WorkspaceDocument} from "../types/workspace";
import {createScopedTranslator} from "../i18n";
import {formatError} from "../i18n/errors";
import {uiMessage} from "../ui-feedback";
import {onLongProposalDocumentRead} from "./proposal-coordinator/refresh-saved-long-proposal";
import {pendingDrafts,onAcceptedEpisode} from "./continuityPending";
import {createContinuityStateDraftCoordinator} from "./continuityStateDraftCoordinator";
import {chapterBeats,chapterOrder,contiguousDrafts,confirmLongContinuityDraft,confirmEpisode,sha256Text} from "./continuityStateConfirmation";
import {resolveContinuityStateModel} from "./continuityStateModel";
import {extractContinuityStateDraft} from "./continuityStateExtraction";
const t=createScopedTranslator("components.writingWorkspaceModule.continuityDraft");
type Input=Omit<ContinuityStateTaskInput,"sourceRevision"|"jobId">;

export type ContinuityDraftContext = Pick<
  ReturnType<typeof useContinuityStateDrafts>,
  "visible" | "saving" | "confirm" | "dismiss"
>;
export const CONTINUITY_DRAFT_CONTEXT_KEY: InjectionKey<ContinuityDraftContext> =
  Symbol("continuity-draft");

export function useContinuityStateDrafts(options:{
 active:()=>string|undefined|null;index:()=>LongWorkspaceIndexSnapshot|null;documents:()=>WorkspaceDocument[];dirty:(id:string)=>boolean;
 settings:()=>ModelSettings|null; model:()=>string;writer:(type:Input["workspaceType"])=>string|undefined;
 refresh:(id:string)=>Promise<unknown>;reload:()=>Promise<unknown>;
 apply:(payload:{id:string;title:string;content:string},revision:number)=>void;
}){
 const saving=ref(false);
 const jobs=new Map<string,string>();
 const coordinator=createContinuityStateDraftCoordinator({
 async extract(input,signal){
 const api=window.maomaoxiezuo;const settings=options.settings();if(!api||!settings)return;
 const model=resolveContinuityStateModel({models:settings.models,configuredModelId:options.model(),defaultModelId:options.writer(input.workspaceType)||settings.defaultModelId});
 if(!model)return;
 return extractContinuityStateDraft(api,model,input,signal);
 },onDraft(draft){pendingDrafts.value=[...pendingDrafts.value,draft];}
 });
 const visible=computed(()=>{
 const id=options.active();if(!id)return [];
 const drafts=pendingDrafts.value.filter(d=>d.workspaceId===id);if(!drafts.length)return [];
 const index=options.index();const order=drafts[0]!.workspaceType==="long"?(index?.bookId===id?chapterOrder(index):[]):options.documents().filter(d=>d.workspaceId===id&&d.draftFileKind==="body").sort((a,b)=>(a.expertSectionOrder??0)-(b.expertSectionOrder??0)).map(d=>d.expertSectionId!);
 return contiguousDrafts(order,drafts);
 });
 function schedule(input:Input,accepted:boolean){
 const key=`${input.workspaceType}:${input.workspaceId}:${input.sectionId}`;
 const jobId=createId("continuity");jobs.set(key,jobId);coordinator.invalidate(input);
 pendingDrafts.value=pendingDrafts.value.filter(d=>d.workspaceType!==input.workspaceType||d.workspaceId!==input.workspaceId||d.sectionId!==input.sectionId);
 if(!input.body.trim()||input.body.length>200000)return;
 void sha256Text(input.body).then(sourceRevision=>{
 if(jobs.get(key)!==jobId)return;
 coordinator.schedule({...input,jobId,sourceRevision},accepted);
 }).catch(()=>undefined);
 }
 function episode(workspaceId:string,sectionId:string,sectionTitle:string,body:string,accepted=true){schedule({workspaceType:"script",workspaceId,sectionId,sectionTitle,body,foreshadowing:[]},accepted);}
 function catalogSaved(document:WorkspaceDocument,payload:{title:string;content:string},accepted=false){
 if(document.workspaceType==="script"&&document.workspaceId&&document.expertSectionId&&document.draftFileKind==="body")episode(document.workspaceId,document.expertSectionId,payload.title,payload.content,accepted);
 }
 function longSaved(bookId:string,fileId:string,body:string,accepted=false){
 const index=options.index();if(index?.bookId!==bookId)return;
 const entry=index.chapters.find(c=>c.body.id===fileId);if(!entry||entry.commitId)return;
 const card=index.plot.chapterCards.find(c=>c.id===entry.chapterCardId);if(!card)return;
 schedule({workspaceType:"long",workspaceId:bookId,sectionId:card.id,sectionTitle:card.title,body,foreshadowing:chapterBeats(index,card.id)},accepted);
 }
 const offLong=onLongProposalDocumentRead(({bookId,file,content})=>longSaved(bookId,file.id,content,true));
 const offScript=onAcceptedEpisode(episode);
 function dismiss(d:ContinuityStateDraft){pendingDrafts.value=pendingDrafts.value.filter(other=>other.workspaceId!==d.workspaceId||other.sectionId!==d.sectionId||other.sourceRevision!==d.sourceRevision);}
 async function confirm(changes:ContinuityStateDraft[]){
 const api=window.maomaoxiezuo;if(!changes.length||saving.value||!api)return;
 saving.value=true;
 try{
 const drafts=changes.map(d=>ContinuityStateDraftSchema.parse(d));
 const first=drafts[0]!;
 if(drafts.some((d,i)=>d.workspaceId!==options.active()||d.sectionId!==visible.value[i]?.sectionId||d.sourceRevision!==visible.value[i]?.sourceRevision))throw new Error(t("stale"));
 if(first.workspaceType==="long"){
 await confirmLongContinuityDraft(api.long,drafts);drafts.forEach(dismiss);await options.refresh(first.workspaceId);
 }else{
 try{for(const d of drafts){
 const {id,saved}=await confirmEpisode(api.catalog,d,options.documents(),options.dirty);
 dismiss(d);options.apply({id,title:saved.title,content:saved.content},saved.projectRevision);
 }}finally{await options.reload();}
 }
 uiMessage.success(t("done"));
 }catch(error){uiMessage.error(formatError(error,t("stale")));}finally{saving.value=false;}
 }
 onScopeDispose(()=>{offLong();offScript();coordinator.dispose();jobs.clear();pendingDrafts.value=[];});
 return {visible,saving,confirm,dismiss,catalogSaved,longSaved};
}
