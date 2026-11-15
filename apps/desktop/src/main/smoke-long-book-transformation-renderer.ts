import type {
  MaomaoxiezuoApi,
  SystemEventEnvelope,
  TransformationJob
} from "@maomaoxiezuo/contracts";

export async function transformationSmokeInRenderer(
  decompositionJobId: string
) {
  const api = (globalThis as unknown as { maomaoxiezuo: MaomaoxiezuoApi })
    .maomaoxiezuo;
  const modelId = "transformation_smoke_model";
  function ensure(condition: unknown, reason: string): asserts condition {
    if (!condition) throw new Error(`Transformation smoke: ${reason}`);
  }
  async function runUnit(job: TransformationJob, unitId: string) {
    const sessionId = `smoke_transformation_${job.id}_${unitId.replaceAll(":", "_")}`;
    const events: SystemEventEnvelope[] = [];
    let resolveTerminal!: () => void;
    const terminal = new Promise<void>((resolve) => {
      resolveTerminal = resolve;
    });
    const unsubscribe = api.events.subscribe((event) => {
      if (
        !("sessionId" in event.payload) ||
        event.payload.sessionId !== sessionId
      )
        return;
      events.push(event);
      if (
        event.type === "agent.message_completed" ||
        event.type === "agent.error"
      )
        resolveTerminal();
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const accepted = await api.extrasAgents.run({
        sessionId,
        modelId,
        thinkingLevel: "off",
        task: {
          agentId: "long-book-transformation",
          profileId: job.profileId,
          input: { jobId: job.id, unitId }
        }
      });
      if (accepted.runtime.mode !== "local-faux")
        throw new Error("transformation smoke selected a provider runtime");
      await Promise.race([
        terminal,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`unit ${unitId} timed out`)),
            45_000
          );
        })
      ]);
      const failure = events.find((event) => event.type === "agent.error");
      if (failure?.type === "agent.error")
        throw new Error(`${failure.payload.code}: ${failure.payload.message}`);
      const output = events.find(
        (event) => event.type === "extras_agent.output_updated"
      );
      if (output?.type !== "extras_agent.output_updated")
        throw new Error(`unit ${unitId} completed without a save receipt`);
      if (
        output.payload.output.kind !== "long-book-transformation" ||
        output.payload.output.receipt.jobId !== job.id ||
        output.payload.output.receipt.unitId !== unitId
      )
        throw new Error(`unit ${unitId} returned a mismatched save receipt`);
    } finally {
      if (timer) clearTimeout(timer);
      unsubscribe();
    }
  }
  async function readTargetBody(job: TransformationJob) {
    const target = job.target;
    if (!target || !job.plan)
      throw new Error("completed job has no target plan");
    const sectionTitle = job.plan.sections[0]!.title;
    if (target.kind === "script") {
      const book = (await api.catalog.index()).books.find(
        (candidate) => candidate.id === target.bookId
      );
      const section = book?.draft.sections.find(
        (candidate) => candidate.title === sectionTitle
      );
      if (!book || !section)
        throw new Error("script target section is missing");
      const document = await api.catalog.readDocument({
        projectId: target.bookId,
        target: "document",
        documentId: section.body.id
      });
      return document.content;
    }

    const opened = await api.long.open({ bookId: target.bookId });
    const chapter = opened.book.workspaceIndex.chapters[0];
    if (!chapter) throw new Error("condensation target chapter is missing");
    return (
      await api.long.readDocument({
        bookId: target.bookId,
        fileId: chapter.body.id,
        offset: 0,
        maxCharacters: 5_000
      })
    ).content;
  }
  const sourceId = "long_book_analysis_source_smoke_transformation";
  const loaded = await api.longBookAnalysis.sources.load(sourceId);
  ensure(loaded.revision && loaded.fingerprint, "source import is unavailable");
  const confirmation = await api.longBookAnalysis.sources.confirm({
    sourceId,
    sourceRevision: loaded.revision,
    fingerprint: loaded.fingerprint,
    range: { start: 1, end: 72 }
  });
  const source = (await api.longBookTransformation.listSources()).find(
    ({ source: candidate }) =>
      candidate.kind === "imported" && candidate.sourceId === sourceId
  );
  ensure(
    source?.source.kind === "imported" &&
      source.source.confirmationId === confirmation.id,
    "confirmed source is missing from the transformation list"
  );

  let unitsRun = 0;
  for (const kind of ["screenplay_adaptation", "condensation"] as const) {
    let job = await api.longBookTransformation.create({
      source: source.source,
      kind,
      options: {
        targetTitle: `冒烟验证 ${kind}`,
        brief: "验证隔离环境中的完整改编保存链路。",
        fidelity: "balanced",
        preserveCharacters: [],
        preservePlotLines: [],
        targetUnits: 1,
        targetCharacters: 5_000,
        ...(kind === "screenplay_adaptation"
          ? { screenplayFormat: "short_drama" as const, episodeMinutes: 2 }
          : {})
      },
      modelId,
      thinkingLevel: "off",
      profileId: "transformation-general"
    });
    ensure(
      job.sourceChapterCount === 72 &&
        job.sourceCharacters === 176_726 &&
        job.units.filter(({ phase }) => phase === "diagnose").length === 6,
      `${kind} did not snapshot the complete 72-chapter source`
    );

    for (let step = 0; job.phase !== "plan_review"; step++) {
      ensure(step < 24, `${kind} did not reach plan review`);
      const unitId = job.nextUnitId;
      ensure(unitId, `${kind} has no next unit during ${job.phase}`);
      await runUnit(job, unitId);
      unitsRun++;
      job = await api.longBookTransformation.get({ jobId: job.id });
    }
    ensure(job.plan?.sections.length === 1, `${kind} plan was not composed`);
    job = await api.longBookTransformation.approvePlan({
      jobId: job.id,
      baseRevision: job.revision
    });
    ensure(job.target, `${kind} target was not created`);

    for (let step = 0; job.phase !== "completed"; step++) {
      ensure(step < 6, `${kind} did not complete draft and review`);
      const unitId = job.nextUnitId;
      ensure(unitId, `${kind} has no next unit during ${job.phase}`);
      await runUnit(job, unitId);
      unitsRun++;
      job = await api.longBookTransformation.get({ jobId: job.id });
    }

    const draftUnit = job.units.find(({ phase }) => phase === "draft");
    ensure(draftUnit, `${kind} draft unit is missing`);
    const record = await api.longBookTransformation.readUnit({
      jobId: job.id,
      unitId: draftUnit.id
    });
    ensure(
      record.result?.kind === "draft" && record.result.body.trim(),
      `${kind} draft result is empty`
    );
    const savedBody = await readTargetBody(job);
    ensure(
      savedBody === record.result.body,
      `${kind} target body differs from the accepted draft`
    );
  }

  const decompositionSource = (
    await api.longBookTransformation.listSources()
  ).find(
    ({ source }) =>
      source.kind === "decomposition" && source.jobId === decompositionJobId
  );
  ensure(
    decompositionSource?.source.kind === "decomposition",
    "completed decomposition is missing from the transformation source list"
  );
  for (const kind of ["screenplay_adaptation", "condensation"] as const) {
    let decompositionJob = await api.longBookTransformation.create({
      source: decompositionSource.source,
      kind,
      options: {
        targetTitle: `拆解成果加工冒烟验证 ${kind}`,
        brief: "验证完成拆解成果可以完成改编或精编并保存正文。",
        fidelity: "balanced",
        preserveCharacters: [],
        preservePlotLines: [],
        targetUnits: 1,
        targetCharacters: 1_200,
        screenplayFormat: "short_drama",
        episodeMinutes: 2
      },
      modelId,
      thinkingLevel: "off",
      profileId: "transformation-general"
    });
    ensure(
      decompositionJob.sourceChapterCount === 3 && decompositionJob.nextUnitId,
      "decomposition source snapshot is incomplete"
    );
    const firstDiagnosis = decompositionJob.nextUnitId;
    await runUnit(decompositionJob, firstDiagnosis);
    unitsRun++;
    decompositionJob = await api.longBookTransformation.get({
      jobId: decompositionJob.id
    });
    ensure(
      decompositionJob.units.find(({ id }) => id === firstDiagnosis)?.status ===
        "done",
      "first diagnosis unit from the decomposition source was not saved"
    );

    for (let step = 0; decompositionJob.phase !== "plan_review"; step++) {
      ensure(step < 24, "decomposition source did not reach plan review");
      const unitId = decompositionJob.nextUnitId;
      ensure(
        unitId,
        `decomposition source has no next unit during ${decompositionJob.phase}`
      );
      await runUnit(decompositionJob, unitId);
      unitsRun++;
      decompositionJob = await api.longBookTransformation.get({
        jobId: decompositionJob.id
      });
    }
    ensure(
      decompositionJob.plan?.sections.length === 1,
      "decomposition source plan was not composed"
    );
    decompositionJob = await api.longBookTransformation.approvePlan({
      jobId: decompositionJob.id,
      baseRevision: decompositionJob.revision
    });
    ensure(
      decompositionJob.target,
      "decomposition source target was not created"
    );

    for (let step = 0; decompositionJob.phase !== "completed"; step++) {
      ensure(
        step < 6,
        "decomposition source did not complete draft and review"
      );
      const unitId = decompositionJob.nextUnitId;
      ensure(
        unitId,
        `decomposition source has no next unit during ${decompositionJob.phase}`
      );
      await runUnit(decompositionJob, unitId);
      unitsRun++;
      decompositionJob = await api.longBookTransformation.get({
        jobId: decompositionJob.id
      });
    }
    const decompositionDraftUnit = decompositionJob.units.find(
      ({ phase }) => phase === "draft"
    );
    ensure(
      decompositionDraftUnit,
      "decomposition source draft unit is missing"
    );
    const decompositionDraft = await api.longBookTransformation.readUnit({
      jobId: decompositionJob.id,
      unitId: decompositionDraftUnit.id
    });
    ensure(
      decompositionDraft.result?.kind === "draft" &&
        decompositionDraft.result.body.trim(),
      "decomposition source draft result is empty"
    );
    ensure(
      (await readTargetBody(decompositionJob)) ===
        decompositionDraft.result.body,
      "decomposition source target body differs from the accepted draft"
    );
    const handoff = await api.longBookTransformation.prepareConversation({
      jobId: decompositionJob.id
    });
    ensure(
      handoff.target?.bookId === decompositionJob.target!.bookId,
      "conversation lost the existing draft"
    );
    if (kind === "screenplay_adaptation") {
      const script = (await api.catalog.index()).books.find(
        ({ id }) => id === handoff.target!.bookId
      );
      ensure(
        script?.bookType === "script" &&
          script.adaptationSource?.bookId === handoff.sourceBookId,
        "material screenplay did not link to the original"
      );
      const plan = await api.catalog.readDocument({
        projectId: handoff.target!.bookId,
        target: "document",
        documentId: "outline"
      });
      ensure(
        plan.content.includes(JSON.stringify(decompositionJob.plan, null, 2)),
        "conversation lost the saved plan"
      );
    }
    ensure(
      (await readTargetBody(decompositionJob)) ===
        decompositionDraft.result.body,
      "conversation changed the draft body"
    );
  }

  return {
    status: "ok",
    kinds: 2,
    unitsRun,
    targetBodiesVerified: true,
    decompositionSourceRun: true,
    decompositionTargetBodyVerified: true,
    decompositionKinds: 2
  };
}
