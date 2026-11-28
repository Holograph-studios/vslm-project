"""
Mog1 AI - Ollama Benchmark Runner
Benchmarks all separate Mog1 Ollama models (modes, Qwen engines, and scratch VSLM)
against the Mog1 Golden Evaluation Suite (`eval_suite.py`).
"""

import os
import sys
import json
import time
import argparse
import urllib.request
import urllib.error
from typing import List, Dict, Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from eval_suite import BENCHMARK_CASES, evaluate_response, run_benchmark
from ollama_manager import OLLAMA_MODELS


def query_ollama(model: str, prompt: str, base_url: str = "http://localhost:11434", timeout: int = 120) -> str:
    url = f"{base_url.rstrip('/')}/api/chat"
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "stream": False,
    }
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            return body.get("message", {}).get("content", "").strip()
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Ollama HTTP {e.code} for model '{model}': {err_body}") from e
    except urllib.error.URLError as e:
        raise ConnectionError(
            f"Cannot reach Ollama server at {base_url}. Ensure Ollama is installed and running (`ollama serve`)."
        ) from e


def benchmark_models(
    models: List[str],
    base_url: str = "http://localhost:11434",
    output_file: str = "ollama_benchmark_results.json",
    timeout: int = 300,
) -> Dict[str, Any]:
    summary: Dict[str, Any] = {}

    for model in models:
        print(f"\n🚀 Benchmarking Ollama model: {model}", flush=True)
        print("-" * 60, flush=True)
        try:
            report = run_benchmark(lambda q, m=model: query_ollama(m, q, base_url=base_url, timeout=timeout))
            summary[model] = report
            print(
                f"  ✅ Overall Accuracy: {report['overall_accuracy_pct']}% "
                f"({report['total_passed']}/{report['total_cases']} passed) "
                f"in {report['elapsed_secs']}s",
                flush=True,
            )
            for cat, data in report["categories"].items():
                print(f"     - {cat}: {data['accuracy']}% ({data['passed']}/{data['total']})", flush=True)
        except Exception as e:
            print(f"  ❌ Skipped '{model}': {e}", flush=True)
            summary[model] = {"error": str(e)}

    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print(f"\n💾 Benchmark results saved to {output_file}")
    return summary


def main():
    parser = argparse.ArgumentParser(description="Benchmark Mog1 Ollama models using eval_suite.py")
    parser.add_argument(
        "--models",
        nargs="+",
        default=list(OLLAMA_MODELS.keys()),
        help="Ollama model names to benchmark (default: all Mog1 Ollama models)",
    )
    parser.add_argument("--url", default="http://localhost:11434", help="Ollama API base URL")
    parser.add_argument("--output", default="ollama_benchmark_results.json", help="Output JSON path")
    parser.add_argument("--timeout", type=int, default=300, help="Per-request timeout in seconds")
    args = parser.parse_args()

    benchmark_models(args.models, base_url=args.url, output_file=args.output, timeout=args.timeout)


if __name__ == "__main__":
    main()
