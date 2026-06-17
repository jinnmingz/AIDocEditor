import { cloneFile } from "@/lib/document/clone-file";

type OutputReadyWaiter = {
  kind: "docx" | "xlsx";
  resolve: () => void;
  reject: (error: Error) => void;
  timeoutId: ReturnType<typeof setTimeout>;
};

export function createOutputReadyGate() {
  let waiter: OutputReadyWaiter | null = null;

  const waitForOutputReady = (kind: "docx" | "xlsx", timeoutMs = 90_000): Promise<void> => {
    if (waiter) {
      clearTimeout(waiter.timeoutId);
      waiter.reject(new Error("输出编辑器等待被覆盖"));
    }

    return new Promise<void>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        waiter = null;
        reject(new Error("处理后文档加载超时，请重试"));
      }, timeoutMs);

      waiter = { kind, resolve, reject, timeoutId };
    });
  };

  const notifyOutputReady = (kind: "docx" | "xlsx") => {
    if (!waiter || waiter.kind !== kind) return;
    clearTimeout(waiter.timeoutId);
    waiter.resolve();
    waiter = null;
  };

  const cancelOutputReady = () => {
    if (!waiter) return;
    clearTimeout(waiter.timeoutId);
    waiter.reject(new Error("操作已取消"));
    waiter = null;
  };

  const cloneSourceToOutput = async (sourceFile: File): Promise<File> => {
    return cloneFile(sourceFile);
  };

  return {
    waitForOutputReady,
    notifyOutputReady,
    cancelOutputReady,
    cloneSourceToOutput,
  };
}

export type OutputReadyGate = ReturnType<typeof createOutputReadyGate>;
