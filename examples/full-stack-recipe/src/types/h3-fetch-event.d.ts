// src/types/h3-fetch-event.d.ts
// H3 v1's published types refer to the service-worker `FetchEvent`, which a Node-only `lib`
// does not declare. With `skipLibCheck: false` this ambient shape is required.
interface FetchEvent {
  respondWith(response: Response | Promise<Response>): void;
}
