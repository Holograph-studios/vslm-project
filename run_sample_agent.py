"""
Mog1 AI Autonomous Agent Client
Executes multi-step reasoning, tool dispatch, and LLM synthesis.
"""

import os
import sys
import json
import time

try:
    from mog1_agent import Mog1Agent
    from safety import is_safe_prompt
except ImportError:
    Mog1Agent = None
    is_safe_prompt = None

def run_agent_workflow(prompt: str, mode: str = "smart"):
    print("=" * 60)
    print(f"🤖 Mog1 AI Agent Client Initialized")
    print(f"📥 Input Prompt: \"{prompt}\"")
    print(f"⚙️  Reasoning Mode: {mode.upper()}")
    print("=" * 60)

    # 1. Safety Guardrail Check
    if is_safe_prompt:
        safe, reason = is_safe_prompt(prompt)
        if not safe:
            print(f"🛡️ [Safety Guard]: Blocked ({reason})")
            return {"status": "error", "message": reason}

    # 2. Local Engine Execution
    if Mog1Agent:
        print("\n⚡ Dispatching to Autonomous Tool Execution Engine...")
        agent = Mog1Agent()
        start = time.time()
        result = agent.run(prompt)
        elapsed = time.time() - start
        
        print("\n" + result)
        print("-" * 60)
        print(f"⏱️ Execution completed in {elapsed:.3f}s\n")
        return {
            "status": "success",
            "prompt": prompt,
            "response": result,
            "latency_sec": round(elapsed, 4)
        }
    else:
        print("Local Mog1Agent not found.")
        return {"status": "error", "message": "Engine missing"}

if __name__ == "__main__":
    test_prompt = "Who discovered gravity and what is 25 * 4?"
    output = run_agent_workflow(test_prompt, mode="smart")
