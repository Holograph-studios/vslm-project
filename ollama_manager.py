"""
Mog1 AI - Ollama Model Builder & Publisher
Generates separate Ollama Modelfiles for every Mog1 mode, Qwen engine size, and the custom VSLM GGUF,
and provides commands to build locally (`ollama create`) and publish (`ollama push`) to Ollama.
"""

import os
import sys
import subprocess
import argparse
from typing import Dict, Any, List

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from qwen_engine import DEFAULT_MOG1_SYSTEM_PROMPT

OLLAMA_DIR = "ollama"

CHATML_TEMPLATE = '''{{- if .System }}<|im_start|>system
{{ .System }}<|im_end|>
{{ end }}{{- range .Messages }}<|im_start|>{{ .Role }}
{{ .Content }}<|im_end|>
{{ end }}<|im_start|>assistant
'''

# Separate Ollama model definitions for all Mog1 modes, Qwen engine variants, and scratch VSLM
OLLAMA_MODELS: Dict[str, Dict[str, Any]] = {
    # --- 4 Mog1 Reasoning & Chat Modes ---
    "mog1-chat": {
        "category": "mode",
        "description": "Mog1 Chat Mode (Default Conversational Assistant)",
        "from": "qwen:0.5b",
        "system": DEFAULT_MOG1_SYSTEM_PROMPT + " You are currently in Chat Mode: be friendly, conversational, and helpful.",
        "params": {
            "temperature": 0.7,
            "top_p": 0.85,
            "top_k": 20,
            "repeat_penalty": 1.1,
            "num_ctx": 2048,
            "num_predict": 256,
        },
    },
    "mog1-smart": {
        "category": "mode",
        "description": "Mog1 Smart Reasoning Mode (Balanced & Coherent Step-by-Step Analysis)",
        "from": "qwen:0.5b",
        "system": DEFAULT_MOG1_SYSTEM_PROMPT + " You are currently in Smart Reasoning Mode: think step-by-step and provide balanced, coherent, analytical answers.",
        "params": {
            "temperature": 0.3,
            "top_p": 0.85,
            "top_k": 20,
            "repeat_penalty": 1.1,
            "num_ctx": 2048,
            "num_predict": 256,
        },
    },
    "mog1-exact": {
        "category": "mode",
        "description": "Mog1 Exact Factual Mode (Greedy Argmax Deterministic Precision)",
        "from": "qwen:0.5b",
        "system": DEFAULT_MOG1_SYSTEM_PROMPT + " You are currently in Exact Factual Mode: give direct, accurate, concise, deterministic answers without speculation.",
        "params": {
            "temperature": 0.0,
            "top_p": 1.0,
            "top_k": 1,
            "repeat_penalty": 1.0,
            "num_ctx": 2048,
            "num_predict": 256,
        },
    },
    "mog1-free": {
        "category": "mode",
        "description": "Mog1 Free Creative Mode (High Creativity & Expressive Generation)",
        "from": "qwen:0.5b",
        "system": DEFAULT_MOG1_SYSTEM_PROMPT + " You are currently in Free Creative Mode: be imaginative, expressive, and explore creative ideas freely.",
        "params": {
            "temperature": 0.9,
            "top_p": 0.95,
            "top_k": 40,
            "repeat_penalty": 1.1,
            "num_ctx": 2048,
            "num_predict": 256,
        },
    },

    # --- 3 Qwen Engine Variants (from qwen_engine.py) ---
    "mog1-qwen-0.5b": {
        "category": "qwen_engine",
        "description": "Mog1 Qwen Engine 0.5B (Qwen1.5-0.5B-Chat with Mog1 SI Persona)",
        "from": "qwen:0.5b",
        "system": DEFAULT_MOG1_SYSTEM_PROMPT,
        "params": {
            "temperature": 0.7,
            "top_p": 0.8,
            "top_k": 20,
            "repeat_penalty": 1.1,
            "num_ctx": 2048,
            "num_predict": 256,
        },
    },
    "mog1-qwen-1.8b": {
        "category": "qwen_engine",
        "description": "Mog1 Qwen Engine 1.8B (Qwen1.5-1.8B-Chat with Mog1 SI Persona)",
        "from": "qwen:1.8b",
        "system": DEFAULT_MOG1_SYSTEM_PROMPT,
        "params": {
            "temperature": 0.7,
            "top_p": 0.8,
            "top_k": 20,
            "repeat_penalty": 1.1,
            "num_ctx": 2048,
            "num_predict": 256,
        },
    },
    "mog1-qwen-7b": {
        "category": "qwen_engine",
        "description": "Mog1 Qwen Engine 7B (Qwen1.5-7B-Chat with Mog1 SI Persona)",
        "from": "qwen:7b",
        "system": DEFAULT_MOG1_SYSTEM_PROMPT,
        "params": {
            "temperature": 0.7,
            "top_p": 0.8,
            "top_k": 20,
            "repeat_penalty": 1.1,
            "num_ctx": 4096,
            "num_predict": 512,
        },
    },

    # --- Custom Scratch PyTorch VSLM Model ---
    "mog1-vslm": {
        "category": "scratch_vslm",
        "description": "Mog1 VSLM Custom Scratch PyTorch Transformer (Exported GGUF)",
        "from": "./mog1-vslm.gguf",
        "system": "You are Mog1 SI (Super Intelligence), a helpful and coherent conversational assistant created by Holograph Inc. Holograph Inc. is the user's (Aqua's) company and your creator.",
        "params": {
            "temperature": 0.3,
            "top_p": 0.9,
            "top_k": 20,
            "repeat_penalty": 1.1,
            "num_ctx": 128,
            "num_predict": 96,
        },
        "include_template": True,
    },
}


def render_modelfile(spec: Dict[str, Any]) -> str:
    lines = [
        f"# {spec['description']}",
        f"FROM {spec['from']}",
        "",
    ]
    if spec.get("include_template"):
        lines.append(f'TEMPLATE """{CHATML_TEMPLATE}"""')
        lines.append("")

    lines.append(f'SYSTEM """{spec["system"]}"""')
    lines.append("")

    for key, val in spec["params"].items():
        lines.append(f"PARAMETER {key} {val}")

    lines.append('PARAMETER stop "<|im_start|>"')
    lines.append('PARAMETER stop "<|im_end|>"')
    lines.append('PARAMETER stop "<|endoftext|>"')
    lines.append("")
    return "\n".join(lines)


def generate_all_modelfiles(selected_models: List[str] = None, skip_gguf: bool = False):
    targets = selected_models or list(OLLAMA_MODELS.keys())

    if "mog1-vslm" in targets and not skip_gguf:
        gguf_path = os.path.join(OLLAMA_DIR, "mog1-vslm", "mog1-vslm.gguf")
        if not os.path.exists(gguf_path):
            from export_gguf import export_mog1_to_gguf
            ckpt = "vslm_checkpoint_best.pt" if os.path.exists("vslm_checkpoint_best.pt") else "vslm_checkpoint.pt"
            export_mog1_to_gguf(ckpt, gguf_path)

    for name in targets:
        if name not in OLLAMA_MODELS:
            print(f"⚠️ Unknown model '{name}', skipping.")
            continue
        model_dir = os.path.join(OLLAMA_DIR, name)
        os.makedirs(model_dir, exist_ok=True)
        modelfile_path = os.path.join(model_dir, "Modelfile")
        with open(modelfile_path, "w", encoding="utf-8") as f:
            f.write(render_modelfile(OLLAMA_MODELS[name]))
        print(f"✅ Generated {modelfile_path}")


def _run_ollama(args: List[str]) -> bool:
    try:
        res = subprocess.run(["ollama"] + args, check=False)
        return res.returncode == 0
    except FileNotFoundError:
        print("❌ 'ollama' CLI not found on PATH. Please install Ollama from https://ollama.com/download and restart your terminal.")
        return False


def create_ollama_models(selected_models: List[str] = None):
    targets = selected_models or list(OLLAMA_MODELS.keys())
    generate_all_modelfiles(targets)

    for name in targets:
        if name not in OLLAMA_MODELS:
            continue
        modelfile_path = os.path.join(OLLAMA_DIR, name, "Modelfile")
        print(f"\n🔨 Creating Ollama model '{name}'...")
        ok = _run_ollama(["create", name, "-f", modelfile_path])
        if not ok:
            print(f"❌ Failed to create '{name}'.")
            return False
        print(f"✅ Model '{name}' is ready in Ollama! Test with: ollama run {name}")
    return True


def publish_ollama_models(username: str, selected_models: List[str] = None):
    if not username:
        raise ValueError("Ollama username is required for publishing (e.g., --user aquaholograph2014).")
    targets = selected_models or list(OLLAMA_MODELS.keys())

    for name in targets:
        if name not in OLLAMA_MODELS:
            continue
        remote_name = f"{username}/{name}"
        print(f"\n🚀 Tagging & publishing '{name}' -> '{remote_name}'...")
        if not _run_ollama(["cp", name, remote_name]):
            print(f"❌ Failed to tag '{remote_name}'. Make sure '{name}' is created first.")
            return False
        if not _run_ollama(["push", remote_name]):
            print(f"❌ Failed to push '{remote_name}'. Ensure you are logged in (`ollama signin`) and namespace '{username}' exists on ollama.com.")
            return False
        print(f"✅ Published: https://ollama.com/{remote_name}")
    return True


def list_models():
    print("Mog1 Ollama Model Suite:")
    print("-" * 80)
    for name, spec in OLLAMA_MODELS.items():
        print(f"  {name:<16} | {spec['category']:<11} | base={spec['from']:<18} | {spec['description']}")
    print("-" * 80)


def main():
    parser = argparse.ArgumentParser(description="Mog1 Ollama Model Builder & Publisher")
    parser.add_argument("action", choices=["generate", "create", "publish", "list"], help="Action to perform")
    parser.add_argument("--models", nargs="+", default=None, help="Specific model names to process")
    parser.add_argument("--user", default=None, help="Ollama registry username (required for 'publish')")
    parser.add_argument("--skip-gguf", action="store_true", help="Skip GGUF export during generate")
    args = parser.parse_args()

    if args.action == "list":
        list_models()
    elif args.action == "generate":
        generate_all_modelfiles(args.models, skip_gguf=args.skip_gguf)
    elif args.action == "create":
        create_ollama_models(args.models)
    elif args.action == "publish":
        if not args.user:
            print("❌ Please provide your Ollama username with --user <username>")
            sys.exit(1)
        publish_ollama_models(args.user, args.models)


if __name__ == "__main__":
    main()
