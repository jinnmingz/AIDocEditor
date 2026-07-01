import type { TextNodeMap } from "@/lib/editor/text-node-map";

/** 单次结构化请求中 nodeMap JSON 的大致字符上限（含 key/value）。 */
const MAX_CHUNK_CHARS = 10_000;

/** 每批至少保留 1 个节点，最多不超过该节点数。 */
const MAX_NODES_PER_CHUNK = 24;

export function chunkNodeMap(map: TextNodeMap): TextNodeMap[] {
  const entries = Object.entries(map);
  if (!entries.length) return [];

  const chunks: TextNodeMap[] = [];
  let current: TextNodeMap = {};
  let currentSize = 2;

  for (const [key, value] of entries) {
    const entrySize = JSON.stringify({ [key]: value }).length + 1;
    const currentKeys = Object.keys(current).length;

    if (currentKeys > 0 && (currentSize + entrySize > MAX_CHUNK_CHARS || currentKeys >= MAX_NODES_PER_CHUNK)) {
      chunks.push(current);
      current = {};
      currentSize = 2;
    }

    current[key] = value;
    currentSize += entrySize;
  }

  if (Object.keys(current).length) {
    chunks.push(current);
  }

  return chunks;
}
