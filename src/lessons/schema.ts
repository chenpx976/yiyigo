export interface Problem {
  black: string;
  white: string; // space separated coordinates A1 B2 etc, skip I, bottom left A1. '' allowed
  turn?: "W"; // default black
  prefix?: string; // alternating moves from turn to set up history e.g. ko
  ask: string;
  hint: string; // user prompt and gentle hint Chinese
  kind?: "point" | "illegal"; // default play a legal move, point = identify intersection, empty or occupied without playing, illegal = try forbidden spot
  answers: Record<string, string>; // key coordinate e.g. E5, value explanatory feedback, can be many options. pass key 'pass'
  reply?: Record<string, string>; // answer coordinate -> space separated forced followup moves to play automatically incl pass
  wrong?: Record<string, string>; // wrong move -> reply sequence
  choices?: string[]; // optional INSTEAD of board input, key answers by correct label
}
export interface Lesson {
  title: string;
  problems: Problem[];
}
export type CourseLesson = Lesson & { id: number; n: number; match: boolean };
