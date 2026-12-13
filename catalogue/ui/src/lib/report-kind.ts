// The reports a page can show (E-13, D-74 to D-76): a type of its own, so the app names them without loading the report
// functions (ReportPage loads in a chunk of its own).
export type ReportKind = 'protection' | 'continuity' | 'review' | 'roadmap' | 'questions' | 'system';
