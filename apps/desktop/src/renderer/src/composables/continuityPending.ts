import { shallowRef } from "vue";
import type { ContinuityStateDraft,WorkspaceRuntimeContext } from "@maomaoxiezuo/contracts/renderer";

// Window-local only. Never store pending notes in conversation history or the ledger.
export const pendingDrafts=shallowRef<ContinuityStateDraft[]>([]);
type EpisodeReader=(bookId:string,id:string,title:string,content:string)=>void;
const readers=new Set<EpisodeReader>();
export function onAcceptedEpisode(read:EpisodeReader){readers.add(read);return ()=>readers.delete(read);}
export function notifyAcceptedEpisode(...args:Parameters<EpisodeReader>){for(const read of readers)read(...args);}
export function pendingReferences(context:WorkspaceRuntimeContext){
 const id=context.longWorkspace?.bookId??context.scriptWorkspace?.id;
 if(!id)return {};
 const notes=pendingDrafts.value.filter(d=>d.workspaceId===id&&d.workspaceType===(context.longWorkspace?"long":"script")).slice(-8).map(d=>({workspaceId:id,sectionId:d.sectionId,sourceRevision:d.sourceRevision,text:d.workspaceType==="script"?d.characterState.slice(0,1200):[d.chapterEndState.slice(0,550),d.handoff.slice(0,640)].join("\n")}));
 return notes.length?{pendingContinuity:notes}:{};
}
