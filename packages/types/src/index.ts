export interface SseEvent<TName extends string = string, TData = unknown> {
  event: TName;
  data: TData;
  id?: string;
}
