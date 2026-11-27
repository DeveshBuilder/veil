import { redactText } from '../engine/piiEngine.ts';
import type { WorkerRequest, WorkerResponse } from '../engine/types.ts';

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, text, options } = event.data;

  try {
    const result = redactText(text, options, (percent, stage) => {
      const progressMsg: WorkerResponse = {
        id,
        kind: 'progress',
        percent,
        stage,
      };
      self.postMessage(progressMsg);
    });

    const response: WorkerResponse = {
      id,
      kind: 'result',
      result,
    };
    self.postMessage(response);
  } catch (err) {
    const errorMsg: WorkerResponse = {
      id,
      kind: 'error',
      message: err instanceof Error ? err.message : 'Processing failed',
    };
    self.postMessage(errorMsg);
  }
};
