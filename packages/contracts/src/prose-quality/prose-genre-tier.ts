export type ProseGenreTier = "A" | "B" | "C";

const GENRE_SUITE_HEADER =
  /^题材套件（([^\n]+?) · ([^\n]+?)｜匹配标签：([^\n]+?)｜([ABC])档）$/mu;

export function parseGenreSuiteHeader(agentsMd: string) {
  return GENRE_SUITE_HEADER.exec(agentsMd);
}

export function parseProseGenreTier(
  agentsMd?: string | null
): ProseGenreTier | undefined {
  return parseGenreSuiteHeader(agentsMd ?? "")?.[4] as
    ProseGenreTier | undefined;
}
