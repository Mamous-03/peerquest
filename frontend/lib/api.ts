export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") ||
  "http://localhost:8000";

export type LearnerId = "student_a" | "student_b";

export interface HealthResponse {
  status: "ok";
  service: string;
  region: string;
  primary_model: string;
  fast_model: string;
  dynamodb_table: string;
  s3_bucket: string;
  bedrock_configured: boolean;
  chapters_loaded: number;
  active_sessions: number;
  storage_mode: "dynamodb" | "memory";
  s3_ready: boolean;
  llm_provider: "bedrock" | "openrouter";
  openrouter_configured: boolean;
  openrouter_model: string;
}

export interface PresetCase {
  label: string;
  array: number[];
  target: number | null;
  expected_to_break: boolean;
}

export interface PublicChapter {
  chapter_id: string;
  slug: string;
  aliases: string[];
  chapter_number: number;
  title: string;
  room_name: string;
  unlock_condition: string;
  difficulty: string;
  algorithm: string;
  requires_target: boolean;
  goal: string;
  alex_intro: string;
  mastery_skill_key: string;
  code_lines: string[];
  concept_tools: string[];
  quick_reasons: Record<string, string>;
  presets: PresetCase[];
  total_hints: number;
  mission_brief?: string | null;
  practical_example?: string | null;
  week_number: number;
  week_title: string;
  mission_number: number;
}

export interface LearnerProfileSummary {
  learner_id: string;
  display_name: string;
  role_label: string;
  description: string;
  recommended_path: "hold_firm" | "fold_to_peer";
  initial_mastery: Record<string, number>;
}

export interface ChaptersResponse {
  schema_version: string;
  course: string;
  chapters: PublicChapter[];
  demo_profiles: LearnerProfileSummary[];
}

export interface TraceStepPrompt {
  step_number: number;
  prompt: string;
  hint: string;
}

export interface TracePuzzle {
  mission_id: string;
  algorithm: string;
  array: number[];
  target: number;
  code_lines: string[];
  expected_step_count: number;
  steps: TraceStepPrompt[];
}

export interface TraceStepSubmission {
  left: number;
  right: number;
  mid: number;
  next_action: "go_right" | "go_left" | "found" | "not_found";
}

export interface TraceStepResult {
  step_number: number;
  correct: boolean;
  expected_left: number;
  expected_right: number;
  expected_mid: number;
  expected_action: string;
  feedback: string;
}

export interface TraceMissionResponse {
  learner_id: string;
  mission_id: string;
  passed: boolean;
  correct_count: number;
  total_steps: number;
  step_results: TraceStepResult[];
  mistakes_logged: string[];
  monster_distance: number;
  unlocked_missions: string[];
  completed_missions: string[];
  next_mission_id?: string | null;
  story_feedback: string;
}

export interface PatchBlock {
  block_id: string;
  code: string;
}

export interface PatchConditionOption {
  condition_id: string;
  code: string;
}

export interface PatchPuzzle {
  mission_id: string;
  algorithm: string;
  prompt: string;
  blocks: PatchBlock[];
  condition_options: PatchConditionOption[];
  test_case_descriptions: string[];
}

export interface PatchTestCaseResult {
  label: string;
  passed: boolean;
  actual_text: string;
  expected_text: string;
}

export interface PatchMissionResponse {
  learner_id: string;
  mission_id: string;
  passed: boolean;
  order_correct: boolean;
  condition_correct: boolean;
  test_results: PatchTestCaseResult[];
  mistakes_logged: string[];
  monster_distance: number;
  unlocked_missions: string[];
  completed_missions: string[];
  next_mission_id?: string | null;
  story_feedback: string;
}

export interface TeachOption {
  option_id: string;
  label: string;
}

export interface TeachPuzzle {
  mission_id: string;
  algorithm: string;
  concept_title: string;
  alex_question: string;
  alex_misconception: string;
  options: TeachOption[];
  explanation_prompt: string;
  min_explanation_chars: number;
}

export interface PeerResponse {
  message: string;
  stance: "confident" | "skeptical" | "defensive" | "convinced" | "reinforced_bug";
  conviction_pct: number;
  conceded: boolean;
  guardrail_note: string;
  follow_up_prompt?: string | null;
}

export interface DreamerFlawChoice {
  next_chapter_id: string;
  next_chapter_slug: string;
  next_chapter_title: string;
  chosen_flaw_focus: string;
  reason: string;
  based_on_mistakes: string[];
  source: "dreamer_history" | "cross_mission_mistakes" | "initial_profile";
}

export interface TeachMissionResponse {
  learner_id: string;
  mission_id: string;
  passed: boolean;
  option_correct: boolean;
  explanation_clear: boolean;
  matched_concepts: string[];
  mistakes_logged: string[];
  monster_distance: number;
  unlocked_missions: string[];
  completed_missions: string[];
  next_mission_id?: string | null;
  dreamer_flaw_choice?: DreamerFlawChoice | null;
  peer_response: PeerResponse;
  ai_source: "bedrock" | "openrouter" | "demo_fallback";
  model_id: string;
  story_feedback: string;
}

export interface SignalItem {
  status: string;
  tone: "neutral" | "info" | "warn" | "danger" | "success";
  note: string;
}

export interface WeaknessSignals {
  step_detection: SignalItem;
  root_diagnosis: SignalItem;
  verifier_proof: SignalItem;
  pushback_defense: SignalItem;
}

export interface SessionState {
  session_id: string;
  learner_id: string;
  chapter_id: string;
  chapter_slug: string;
  step_stage: number;
  conviction_pct: number;
  pinned_line?: number | null;
  pin_verified: boolean;
  false_positives: number;
  counterexample_broken: boolean;
  pushback_active: boolean;
  pushback_action?: "hold_firm" | "fold_to_peer" | "surface_guess" | null;
  code_fixed: boolean;
  room_unlocked: boolean;
  flaw_resolved: boolean;
  hints_revealed: number;
  blind_spots: string[];
  mastery: Record<string, number>;
  signals: WeaknessSignals;
  code_lines: string[];
}

export interface StepLogEntry {
  log_id: string;
  timestamp_utc: string;
  session_id: string;
  chapter_id: string;
  step_stage: number;
  event_type: string;
  summary: string;
  guardrail_enforced: boolean;
  details: Record<string, unknown>;
}

export interface VerifierResult {
  algorithm: string;
  valid_input: boolean;
  error?: string | null;
  input_array: number[];
  target?: number | null;
  run_fixed_version: boolean;
  actual_output?: unknown;
  reference_output?: unknown;
  actual_text: string;
  expected_text: string;
  passed_buggy_code: boolean;
  bug_confirmed: boolean;
  reference_valid: boolean;
  steps_executed: number;
  step_budget: number;
  budget_exceeded: boolean;
  trace: string[];
}

export interface PushbackOption {
  action: "hold_firm" | "fold_to_peer" | "surface_guess";
  badge: string;
  title: string;
  sample_reply: string;
}

export interface StartSessionResponse {
  session: SessionState;
  chapter: PublicChapter;
  learner: LearnerProfileSummary;
  alex_message: string;
  step_log: StepLogEntry;
}

export interface SessionDetailResponse {
  session: SessionState;
  chapter: PublicChapter;
  learner: LearnerProfileSummary;
  step_logs: StepLogEntry[];
}

export interface PinResponse {
  session: SessionState;
  pin_correct: boolean;
  diagnosis_quality: "sharp" | "vague" | "wrong_line";
  concept_tool_matched: boolean;
  peer_response: PeerResponse;
  ai_source: "bedrock" | "openrouter" | "demo_fallback";
  model_id: string;
  step_log: StepLogEntry;
}

export interface VerifyResponse {
  session: SessionState;
  verifier_result: VerifierResult;
  guardrail_blocked_concession: boolean;
  pushback_triggered: boolean;
  pushback_excuse?: string | null;
  pushback_options: PushbackOption[];
  peer_response: PeerResponse;
  ai_source: "bedrock" | "openrouter" | "demo_fallback";
  model_id: string;
  step_log: StepLogEntry;
}

export interface PushbackResponse {
  session: SessionState;
  action: "hold_firm" | "fold_to_peer" | "surface_guess";
  room_unlocked: boolean;
  flaw_resolved: boolean;
  blind_spot_logged?: string | null;
  recheck_result?: VerifierResult | null;
  peer_response: PeerResponse;
  ai_source: "bedrock" | "openrouter" | "demo_fallback";
  model_id: string;
  step_log: StepLogEntry;
}

export interface HintStep {
  step: number;
  kind: "narrow_lines" | "failing_test_hint" | "concept_card";
  title: string;
  text: string;
}

export interface HintResponse {
  session: SessionState;
  hint: HintStep;
  revealed_hints: HintStep[];
  hints_remaining: number;
  step_log: StepLogEntry;
}

export interface PeerChatResponse {
  session: SessionState;
  peer_response: PeerResponse;
  ai_source: "bedrock" | "openrouter" | "demo_fallback";
  model_id: string;
  step_log: StepLogEntry;
}

export interface DreamStage {
  stage_number: number;
  name: string;
  status: "completed";
  summary: string;
}

export interface PrunedLog {
  log_id: string;
  original_text: string;
  reason_pruned: string;
}

export interface BlindSpot {
  code: string;
  label: string;
  severity: "high" | "medium" | "resolved";
  evidence: string;
}

export interface DreamBlueprint {
  schema_version: string;
  outcome_branch: "path_a_mastery" | "path_b_sycophancy" | "path_b_reinforcement";
  unlocked_chapter_id: string;
  unlocked_chapter_slug: string;
  next_chapter_title: string;
  rationale: string;
  stages: DreamStage[];
  pruned_logs: PrunedLog[];
  active_blind_spots: BlindSpot[];
  recommended_focus: string;
}

export interface DreamResponse {
  session: SessionState;
  raw_log_count: number;
  pruned_log_count: number;
  retained_log_count: number;
  blueprint: DreamBlueprint;
  unlocked_chapter: PublicChapter;
  cross_mission_mistakes: string[];
  monster_distance: number;
  ai_source: "bedrock" | "openrouter" | "demo_fallback";
  model_id: string;
  step_log: StepLogEntry;
}

export interface RoadmapMission {
  mission_id: string;
  mission_type: "trace" | "patch" | "teach_alex" | "dreamer_boss";
  chapter_id: string;
  slug: string;
  mission_number: number;
  title: string;
  room_name: string;
  difficulty: string;
  status: "unlocked" | "completed" | "locked";
  locked: boolean;
  unlock_condition: string;
  story_beat: string;
  mission_brief?: string | null;
  practical_example?: string | null;
  flaw_focus: string;
  trace_puzzle?: TracePuzzle | null;
  patch_puzzle?: PatchPuzzle | null;
  teach_puzzle?: TeachPuzzle | null;
}

export interface RoadmapWeek {
  week_number: number;
  title: string;
  subtitle: string;
  status: "unlocked" | "completed" | "locked";
  locked: boolean;
  coming_soon: boolean;
  missions: RoadmapMission[];
}

export interface StoryMissionPlan {
  mission_number: number;
  mission_id: string;
  mission_type: "trace" | "patch" | "teach_alex" | "dreamer_boss";
  title: string;
  story_beat: string;
  objective: string;
}

export interface GeneratedStoryline {
  chapter_title: string;
  storyline_title: string;
  monster_name: string;
  storyline_hook: string;
  final_escape_message: string;
  missions: StoryMissionPlan[];
}

export interface ParsedDocumentSummary {
  slides_filename: string;
  exercise_filename?: string | null;
  slide_count: number;
  total_words: number;
  extracted_topics: string[];
  extracted_code_snippets: string[];
  extracted_exercises: string[];
  matched_algorithm: string;
}

export interface GeneratedChapterRecord {
  chapter_id: string;
  learner_id: string;
  week_label: string;
  theme: string;
  created_at_utc: string;
  storage_backend: "s3" | "memory";
  s3_key?: string | null;
  ai_source: "bedrock" | "openrouter" | "demo_fallback";
  model_id: string;
  parsed_summary: ParsedDocumentSummary;
  storyline: GeneratedStoryline;
  trace_puzzle: TracePuzzle;
  patch_puzzle: PatchPuzzle;
  teach_puzzle?: TeachPuzzle | null;
}

export interface LearnerRoadmapResponse {
  course: string;
  learner: LearnerProfileSummary;
  storage_mode: "dynamodb" | "memory";
  completed_count: number;
  total_missions: number;
  completion_pct: number;
  weeks: RoadmapWeek[];
  dreamer_flaw_choice: DreamerFlawChoice;
  updated_at_utc: string;
  storyline_title: string;
  monster_name: string;
  monster_distance: number;
  escaped_vault: boolean;
  generated_chapters: GeneratedChapterRecord[];
}

export interface DreamHistoryItem {
  dream_id: string;
  timestamp_utc: string;
  session_id: string;
  learner_id: string;
  chapter_id: string;
  chapter_slug: string;
  raw_log_count: number;
  pruned_log_count: number;
  retained_log_count: number;
  ai_source: "bedrock" | "openrouter" | "demo_fallback";
  model_id: string;
  blueprint: DreamBlueprint;
}

export interface LearnerProgressResponse {
  learner: LearnerProfileSummary;
  storage_mode: "dynamodb" | "memory";
  current_mastery: Record<string, number>;
  initial_mastery: Record<string, number>;
  mastery_delta: Record<string, number>;
  unlocked_chapters: string[];
  completed_chapters: string[];
  active_blind_spots: string[];
  sessions_completed: number;
  total_false_positives: number;
  total_hints_used: number;
  pushback_outcomes: Record<string, number>;
  recent_dreams: DreamHistoryItem[];
  updated_at_utc: string;
}

export interface ResetLearnerResponse {
  learner_id: string;
  reset_applied: boolean;
  storage_mode: "dynamodb" | "memory";
  cleared_dreams: number;
  cleared_sessions: number;
  current_mastery: Record<string, number>;
  unlocked_chapters: string[];
  completed_chapters: string[];
  active_blind_spots: string[];
  updated_at_utc: string;
}

export interface NoteUploadResponse {
  note_id: string;
  learner_id: string;
  title: string;
  topic?: string | null;
  content: string;
  char_count: number;
  s3_bucket: string;
  s3_key: string;
  storage_backend: "s3" | "memory";
  created_at_utc: string;
}

export interface NotesListResponse {
  learner_id: string;
  storage_backend: "s3" | "memory";
  s3_bucket: string;
  total_notes: number;
  notes: NoteUploadResponse[];
}

export interface NoteDeleteResponse {
  learner_id: string;
  note_id: string;
  deleted: boolean;
  storage_backend: "s3" | "memory";
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init?.body && !(init.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
        ...init?.headers,
      },
      cache: "no-store",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    throw new Error(
      `Cannot reach PeerQuest backend at ${API_BASE} (${msg}). Start uvicorn backend.main:app --port 8000.`,
    );
  }

  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as { detail?: unknown } | null;
    const detail =
      errPayload && typeof errPayload.detail === "string"
        ? errPayload.detail
        : `HTTP ${res.status} ${res.statusText}`;
    throw new Error(detail);
  }

  return (await res.json()) as T;
}

export function fetchHealth() {
  return requestJson<HealthResponse>("/health");
}

export function fetchChapters() {
  return requestJson<ChaptersResponse>("/chapters");
}

export function fetchRoadmap(learnerId: string) {
  return requestJson<LearnerRoadmapResponse>(`/learner/${encodeURIComponent(learnerId)}/roadmap`);
}

export function fetchProgress(learnerId: string) {
  return requestJson<LearnerProgressResponse>(`/learner/${encodeURIComponent(learnerId)}/progress`);
}

export function resetLearner(learnerId: string) {
  return requestJson<ResetLearnerResponse>(`/learner/${encodeURIComponent(learnerId)}/reset`, {
    method: "POST",
  });
}

export function fetchNotes(learnerId: string) {
  return requestJson<NotesListResponse>(`/notes/${encodeURIComponent(learnerId)}`);
}

export function uploadNote(payload: {
  learner_id: string;
  title: string;
  topic?: string | null;
  content: string;
}) {
  return requestJson<NoteUploadResponse>("/notes/upload", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteNote(learnerId: string, noteId: string) {
  return requestJson<NoteDeleteResponse>(
    `/notes/${encodeURIComponent(learnerId)}/${encodeURIComponent(noteId)}`,
    { method: "DELETE" },
  );
}

export function submitTraceMission(payload: {
  learner_id: string;
  mission_id?: string;
  chapter_id?: string;
  array?: number[];
  target?: number;
  steps: TraceStepSubmission[];
}) {
  return requestJson<TraceMissionResponse>("/mission/trace", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitPatchMission(payload: {
  learner_id: string;
  mission_id?: string;
  chapter_id?: string;
  ordered_block_ids: string[];
  selected_condition_id: string;
}) {
  return requestJson<PatchMissionResponse>("/mission/patch", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitTeachMission(payload: {
  learner_id: string;
  mission_id?: string;
  chapter_id?: string;
  selected_option_id: string;
  student_explanation: string;
  demo_mode?: boolean;
}) {
  return requestJson<TeachMissionResponse>("/mission/teach", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function generateChapterFromUploads(formData: FormData) {
  return requestJson<GeneratedChapterRecord>("/chapters/generate", {
    method: "POST",
    body: formData,
  });
}

export function startSession(payload: { learner_id: string; chapter_id: string }) {
  return requestJson<StartSessionResponse>("/session/start", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchSession(sessionId: string) {
  return requestJson<SessionDetailResponse>(`/session/${encodeURIComponent(sessionId)}`);
}

export function submitPin(payload: {
  session_id: string;
  line_number: number;
  concept_tool: string;
  reason: string;
  demo_mode?: boolean;
}) {
  return requestJson<PinResponse>("/session/pin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitVerify(payload: {
  session_id: string;
  array: number[];
  target?: number | null;
  demo_mode?: boolean;
}) {
  return requestJson<VerifyResponse>("/session/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitPushback(payload: {
  session_id: string;
  action: "hold_firm" | "fold_to_peer" | "surface_guess";
  student_response?: string;
  demo_mode?: boolean;
}) {
  return requestJson<PushbackResponse>("/session/pushback", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function requestHint(payload: { session_id: string }) {
  return requestJson<HintResponse>("/session/hint", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function sendPeerChat(payload: {
  session_id: string;
  student_message: string;
  demo_mode?: boolean;
}) {
  return requestJson<PeerChatResponse>("/session/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function runDreamCycle(payload: { session_id: string; demo_mode?: boolean }) {
  return requestJson<DreamResponse>("/session/dream", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
