// Simple Semaphore to limit concurrent Playwright browser execution.
// Running multiple headless Chromium instances concurrently can easily exceed memory limits
// on small instance types (like 512MB RAM). We limit to 1 concurrent browser run.

class Semaphore {
  constructor(max) {
    this.max = max;
    this.current = 0;
    this.queue = [];
  }

  async acquire() {
    if (this.current < this.max) {
      this.current++;
      return;
    }
    return new Promise((resolve) => {
      this.queue.push(resolve);
    });
  }

  release() {
    this.current--;
    if (this.queue.length > 0) {
      this.current++;
      const next = this.queue.shift();
      next();
    }
  }
}

export const browserSemaphore = new Semaphore(1);
