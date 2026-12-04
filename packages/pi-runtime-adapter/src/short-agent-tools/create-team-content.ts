import {
  assertDispatchWrite,
  resolveTeamSource,
  validateTeamSource,
  type TeamDispatchToolsInput
} from "../team-dispatch-guard";

interface CreateTextInput {
  content?: string;
  state?: string;
  character_state?: string;
  source_result_id?: string;
  source_section_id?: string;
  state_source_result_id?: string;
  state_source_section_id?: string;
}

export function assertPlotStageDescription(
  input: TeamDispatchToolsInput,
  description?: string
): void {
  if (
    input.teamDispatchOnly &&
    description !== undefined &&
    (description.trim().length > 80 || /[\r\n\u2028\u2029]/u.test(description))
  )
    throw new Error(
      input.promptLocale === "en-US"
        ? "In team dispatch mode, plot_stage meta.description must be a single-line structural label of at most 80 characters. Delegate plot content and save it with source_result_id."
        : "团队委派模式下，plot_stage 的 meta.description 仅接受不超过 80 字的单行结构标签。剧情内容须委派后用 source_result_id 写入。"
    );
}

export function validateCreateText(
  input: TeamDispatchToolsInput,
  fields: CreateTextInput
): void {
  assertDispatchWrite(
    input,
    [fields.content, fields.state, fields.character_state].some((value) =>
      Boolean(value?.trim())
    ),
    "create"
  );
  validateTeamSource(
    input,
    fields.source_result_id,
    fields.source_section_id,
    fields.content !== undefined ? ["content"] : []
  );
  validateTeamSource(
    input,
    fields.state_source_result_id,
    fields.state_source_section_id,
    [
      ...(fields.state !== undefined ? ["state"] : []),
      ...(fields.character_state !== undefined ? ["character_state"] : [])
    ],
    "state_"
  );
  if (fields.state !== undefined && fields.character_state !== undefined)
    throw new Error(
      input.promptLocale === "en-US"
        ? "Supply only one of state and character_state."
        : "state 和 character_state 只能传一个。"
    );
}

export async function resolveCreateText(
  input: TeamDispatchToolsInput,
  fields: CreateTextInput,
  signal?: AbortSignal
): Promise<{ content: string; state: string }> {
  const bodySource =
    fields.source_result_id === undefined
      ? undefined
      : await resolveTeamSource(
          input,
          fields.source_result_id,
          fields.source_section_id,
          signal
        );
  const stateSource =
    fields.state_source_result_id === undefined
      ? undefined
      : await resolveTeamSource(
          input,
          fields.state_source_result_id,
          fields.state_source_section_id,
          signal
        );
  return {
    content: bodySource?.text ?? fields.content ?? "",
    state: stateSource?.text ?? fields.state ?? fields.character_state ?? ""
  };
}
