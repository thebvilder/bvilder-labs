export interface ContentCheckItem {
  collection: string;
  itemId: string;
  title?: string;
}

export interface RouteTextAssertion {
  route: string;
  text: string;
}

export function verifyEvaluationEdgeContent(options: {
  baseUrl: string;
  evalToken?: string | null;
  publishedItems?: ContentCheckItem[];
  draftItems?: ContentCheckItem[];
  expectPresent?: RouteTextAssertion[];
  expectAbsent?: RouteTextAssertion[];
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
}): Promise<{
  ok: boolean;
  origin: string;
  publishedVerifiedCount?: number;
  draftAbsenceVerifiedCount?: number;
  checks: Array<Record<string, unknown>>;
  errors: string[];
}>;
