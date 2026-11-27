import { shallowRef } from "vue";
import type {
  AgentTeamWorkspaceType,
  LinkedMaterialIdsByKind,
  LinkedSkillIdsByKind
} from "@maomaoxiezuo/contracts";

export type BookLibraryBindingChange = {
  linkedSkillIdsByKind: LinkedSkillIdsByKind;
  linkedMaterialIdsByKind: LinkedMaterialIdsByKind;
};

export interface BookBindingsTarget {
  bookId: string;
  title: string;
  workspaceType: AgentTeamWorkspaceType;
  initialSkills: LinkedSkillIdsByKind;
  initialMaterials: LinkedMaterialIdsByKind;
  saveLibraries(change: BookLibraryBindingChange): Promise<void>;
  close(): void;
}

export const bookBindingsTarget = shallowRef<BookBindingsTarget | null>(null);
