import { runFairSimulation } from './fairEngine';
import type { FairScenario, SimulationResult } from '../types/fair';

interface PendingRequest {
  scenario: FairScenario;
  trials: number;
  resolve: (result: SimulationResult) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
let workerUnavailable = false;
let sequence = 0;
const pending = new Map<number, PendingRequest>();

function handleWorkerFailure() {
  // Fall back to the synchronous engine for every queued request so the UI
  // never hangs if modules workers are blocked by the host environment.
  const queued = Array.from(pending.entries());
  pending.clear();
  worker?.terminate();
  worker = null;
  workerUnavailable = true;
  for (const [, request] of queued) {
    try {
      request.resolve(runFairSimulation(request.scenario, request.trials));
    } catch (error: any) {
      request.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }
}

function getWorker(): Worker | null {
  if (workerUnavailable) return null;
  if (worker) return worker;
  if (typeof Worker === 'undefined') {
    workerUnavailable = true;
    return null;
  }
  try {
    worker = new Worker(new URL('../workers/simulationWorker.ts', import.meta.url), {
      type: 'module'
    });
    worker.onmessage = (event: MessageEvent<{ requestId: number; result?: SimulationResult; error?: string }>) => {
      const { requestId, result, error } = event.data;
      const request = pending.get(requestId);
      if (!request) return;
      pending.delete(requestId);
      if (error || !result) {
        request.reject(new Error(error || 'Simulation returned no result'));
      } else {
        request.resolve(result);
      }
    };
    worker.onerror = (event) => {
      console.warn('Simulation worker error, falling back to main thread:', event.message);
      handleWorkerFailure();
    };
  } catch (error) {
    console.warn('Unable to start simulation worker, using main thread:', error);
    workerUnavailable = true;
    worker = null;
  }
  return worker;
}

/**
 * Runs a FAIR Monte Carlo simulation off the main thread when possible.
 * The 2,000-trial previews and 50k–100k full runs share this queue, keeping
 * slider interaction smooth while the engine crunches.
 */
export function runSimulationAsync(
  scenario: FairScenario,
  trials: number
): Promise<SimulationResult> {
  const target = Math.max(100, Math.floor(trials));
  const activeWorker = getWorker();
  if (!activeWorker) {
    return new Promise((resolve, reject) => {
      // Yield one frame so React can paint the "simulating" state first.
      setTimeout(() => {
        try {
          resolve(runFairSimulation(scenario, target));
        } catch (error: any) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      }, 0);
    });
  }

  return new Promise((resolve, reject) => {
    const requestId = ++sequence;
    pending.set(requestId, {
      scenario: JSON.parse(JSON.stringify(scenario)),
      trials: target,
      resolve,
      reject
    });
    try {
      activeWorker.postMessage({ requestId, scenario, trials: target });
    } catch (error) {
      pending.delete(requestId);
      // Structured clone can fail for exotic values; retry via the main engine.
      setTimeout(() => {
        try {
          resolve(runFairSimulation(scenario, target));
        } catch (fallbackError: any) {
          reject(fallbackError instanceof Error ? fallbackError : new Error(String(fallbackError)));
        }
      }, 0);
    }
  });
}
