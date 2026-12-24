import {it,expect,vi} from "vitest";
import type {ContinuityStateDraft,MaomaoxiezuoApi,LongWorkspaceIndexSnapshot} from "@maomaoxiezuo/contracts/renderer";
import {confirmLongContinuityDraft,contiguousDrafts,sha256Text,confirmEpisode} from "./continuityStateConfirmation";
import type {WorkspaceDocument} from "../types/workspace";
const bookId="longbook_demo";
async function draft(id:string):Promise<ContinuityStateDraft>{return {workspaceType:"long",workspaceId:bookId,sectionId:id,sectionTitle:id,sourceRevision:await sha256Text(id),chapterEndState:`end ${id}`,handoff:`next ${id}`,characterState:"state",foreshadowing:[]};}
function fixture(ids:string[]){
 const chapters=ids.map(chapterCardId=>({chapterCardId,body:{id:`file_${chapterCardId}`},handoff:{id:`file_next_${chapterCardId}`},characterState:{id:`file_end_${chapterCardId}`}}));
 const workspaceIndex={bookId,chapters,plot:{volumes:[],foreshadowing:[],narrativePlacements:[],chapterCards:ids.map((id,i)=>({id,narrativeOrder:i+1}))}} as unknown as LongWorkspaceIndexSnapshot;
 const commitChapter=vi.fn();
 const api={getWorkspaceIndex:async()=>({workspaceIndex}),readDocument:async({fileId}:{fileId:string})=>{const content=chapters.find(c=>c.body.id===fileId)?.chapterCardId??"";return {bookId,file:{id:fileId},content,offset:0,totalCharacters:content.length,nextOffset:null};},commitChapter} as unknown as MaomaoxiezuoApi["long"];
 return {commitChapter,api};
}
it("groups only adjacent chapters and submits one version-checked checkpoint on explicit confirmation",async()=>{
 const ids=["chapter_one","chapter_two","chapter_three","chapter_four"];const {commitChapter,api}=fixture(ids);
 const drafts=await Promise.all([ids[1]!,ids[3]!,ids[0]!].map(draft));const batch=contiguousDrafts(ids,drafts);
 expect(batch.map(d=>d.sectionId)).toEqual(ids.slice(0,2));expect(commitChapter).not.toHaveBeenCalled();
 await confirmLongContinuityDraft(api,batch);expect(commitChapter).toHaveBeenCalledOnce();
 const input=commitChapter.mock.calls[0]![0];expect(input.checkpointChapterCardId).toBe(ids[1]);expect(input.preparation.bodyVersions).toHaveLength(2);expect(input.preparation.batch.documentWrites.map((w:{content:string})=>w.content)).toEqual([expect.stringContaining("end chapter_one"),expect.stringContaining("next chapter_two")]);
});
it("rejects a stale single chapter and commits a current one",async()=>{
 const {api,commitChapter}=fixture(["chapter_one"]);const d=await draft("chapter_one");await expect(confirmLongContinuityDraft(api,[{...d,sourceRevision:"x"}])).rejects.toThrow();expect(commitChapter).not.toHaveBeenCalled();await confirmLongContinuityDraft(api,[d]);expect(commitChapter).toHaveBeenCalledOnce();
});
it("checks the saved episode and state revision before a catalog CAS; no force or unsaved overwrite",async()=>{
 const d={...await draft("episode_a"),workspaceType:"script" as const};const docs=["body","character-state"].map(kind=>({id:kind,catalogDocumentId:kind,draftFileKind:kind,workspaceId:bookId,workspaceType:"script",expertSectionId:d.sectionId})) as WorkspaceDocument[];
 const saveDocument=vi.fn();const api={readDocument:async()=>({content:"episode_a",revision:"v1",projectRevision:7}),saveDocument} as unknown as MaomaoxiezuoApi["catalog"];
 await expect(confirmEpisode(api,d,docs,()=>true)).rejects.toThrow();await expect(confirmEpisode(api,{...d,sourceRevision:"wrong"},docs,()=>false)).rejects.toThrow();expect(saveDocument).not.toHaveBeenCalled();await confirmEpisode(api,d,docs,()=>false);expect(saveDocument).toHaveBeenCalledExactlyOnceWith({bookId,documentId:"character-state",content:"state",baseRevision:"v1",baseProjectRevision:7});
});
