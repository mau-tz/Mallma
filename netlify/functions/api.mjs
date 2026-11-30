import { getStore } from "@netlify/blobs";
import { makeApi } from "../../lib/api.mjs";
export default async function handler(request, context) {
  return makeApi(getStore({ name: "mallma-data", consistency: "strong" }))(
    request,
    context,
  );
}
