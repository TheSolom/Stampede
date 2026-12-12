export interface RequestWithId {
    headers: Record<string, string | string[] | undefined>;
    requestId?: string;
}
