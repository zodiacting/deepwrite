import { LongCommitChapterInputSchema, type ContinuityStateDraft, type LongWorkspaceIndexSnapshot,type MaomaoxiezuoApi } from "@maomaoxiezuo/contracts/renderer";
import { createId } from "@maomaoxiezuo/shared";
import type { WorkspaceDocument } from "../types/workspace";
import { readLongDocumentFullContent } from "../utils/longWorldbuildingSync";
import {createScopedTranslator} from "../i18n";
const t=createScopedTranslator("components.writingWorkspaceModule.continuityDraft");
export async function sha256Text(value:string){
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
}
export function chapterBeats(index:LongWorkspaceIndexSnapshot,id:string){
 const placements=new Map(index.plot.narrativePlacements.map(p=>[p.id,p.chapterCardId]));
 return index.plot.foreshadowing.flatMap(thread=>thread.beats.filter(b=>(b.chapterCardId??placements.get(b.placementId??""))===id).map(b=>({beatId:b.id,title:thread.title,note:[b.plannedScope,b.note].filter(Boolean).join(" · ").slice(0,4000)})));
}
export function chapterOrder(index:LongWorkspaceIndexSnapshot){
 const volumes=new Map(index.plot.volumes.map(v=>[v.id,v.order]));
 return [...index.plot.chapterCards].sort((a,b)=>(volumes.get(a.volumeId)??0)-(volumes.get(b.volumeId)??0)||a.narrativeOrder-b.narrativeOrder).map(c=>c.id);
}
export function contiguousDrafts(order:readonly string[],drafts:readonly ContinuityStateDraft[]){
 const byId=new Map(drafts.map(d=>[d.sectionId,d]));const batch:ContinuityStateDraft[]=[];
 for(const id of order){const draft=byId.get(id);if(draft)batch.push(draft);else if(batch.length)break;}
 return batch;
}
export async function confirmLongContinuityDraft(api:Pick<MaomaoxiezuoApi["long"],"getWorkspaceIndex"|"readDocument"|"commitChapter">,drafts:readonly ContinuityStateDraft[]){
 const bookId=drafts[0]!.workspaceId;
 const {workspaceIndex:index}=await api.getWorkspaceIndex({bookId});
 const entries=new Map(index.chapters.map(c=>[c.chapterCardId,c]));
 const ordered=contiguousDrafts(chapterOrder(index),drafts);
 if(index.bookId!==bookId||ordered.length!==drafts.length||ordered.some((d,i)=>d!==drafts[i]||d.workspaceType!=="long"||d.workspaceId!==bookId))throw new Error(t("stale"));
 const read=(fileId:string)=>readLongDocumentFullContent(req=>api.readDocument(req),bookId,fileId);
 const bodyVersions=[];
 const decisions:Record<string,{status:"missed"|"committed";note:string}>={};
 const changes:string[]=[];
 for(const d of ordered){
  const entry=entries.get(d.sectionId);
  if(!entry||entry.commitId) throw new Error(t("stale"));
  const body=await read(entry.body.id);
  if(await sha256Text(body)!==d.sourceRevision)throw new Error(t("stale"));
  bodyVersions.push({fileId:entry.body.id,expectedSha256:d.sourceRevision});
  const beats=chapterBeats(index,d.sectionId);
  if(beats.length!==d.foreshadowing.length)throw new Error(t("stale"));
  for(const beat of beats){
   const point=d.foreshadowing.find(b=>b.beatId===beat.beatId);
   if(!point||(point.status==="committed"&&(!point.quote||!body.includes(point.quote)))) throw new Error(t("stale"));
   const note=[point.quote&&`「${point.quote}」`,point.note].filter(Boolean).join(" ").slice(0,4000);
   decisions[beat.beatId]={status:point.status,note};
   changes.push(`${d.sectionTitle} · ${beat.title} [${point.status}] ${note}`);
  }
 }
 const checkpointChapterCardId=ordered.at(-1)!.sectionId;
 const end=entries.get(checkpointChapterCardId)!;
 const updatedAt=new Date().toISOString();
 const join=(key:"chapterEndState"|"handoff")=>ordered.map(d=>ordered.length>1?`## ${d.sectionTitle}\n${d[key]}`:d[key]).join("\n\n");
 const writes=[[end.characterState.id,join("chapterEndState")],[end.handoff.id,join("handoff")],...(changes.length?[[end.foreshadowingChanges.id,changes.join("\n")]]:[])];
 const documentWrites=await Promise.all(writes.map(async ([fileId,content])=>{
 const old=await read(fileId!);
 return {mode:"replace",proposalId:createId("proposal"),fileId,content,expectedSha256:await sha256Text(old),updatedAt,reason:t("commit")};
 }));
 await api.commitChapter(LongCommitChapterInputSchema.parse({mode:"text_files_batch",bookId,chapterCardIds:ordered.map(d=>d.sectionId),checkpointChapterCardId,commitMessage:t("commit"),foreshadowingBeatDecisions:decisions,preparation:{commitId:createId("commit"),bodyVersions,batch:{updatedAt,operations:[],documentWrites}}}));
}
export async function confirmEpisode(api:Pick<MaomaoxiezuoApi["catalog"],"readDocument"|"saveDocument">,draft:ContinuityStateDraft,documents:readonly WorkspaceDocument[],dirty:(id:string)=>boolean){
 const bookId=draft.workspaceId;
 const pair=documents.filter(doc=>doc.workspaceType==="script"&&doc.workspaceId===bookId&&doc.expertSectionId===draft.sectionId);
 const body=pair.find(doc=>doc.draftFileKind==="body");const state=pair.find(doc=>doc.draftFileKind==="character-state");
 if(!body?.catalogDocumentId||!state?.catalogDocumentId||draft.workspaceType!=="script")throw new Error(t("stale"));
 const read=(documentId:string)=>api.readDocument({projectId:bookId,target:"document",documentId});
 const [current,old]=await Promise.all([read(body.catalogDocumentId),read(state.catalogDocumentId)]);
 if(current.projectRevision!==old.projectRevision||await sha256Text(current.content)!==draft.sourceRevision||pair.some(d=>dirty(d.id)))throw new Error(t("stale"));
 const saved=await api.saveDocument({bookId,documentId:state.catalogDocumentId,content:draft.characterState,baseRevision:old.revision,baseProjectRevision:current.projectRevision});
 return {id:state.id,saved};
}
