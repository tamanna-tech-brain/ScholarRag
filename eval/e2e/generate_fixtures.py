"""Generates tiny, crisp PDF fixtures for Playwright E2E tests."""

from pathlib import Path
import pymupdf

FIXTURES_DIR = Path(__file__).parent / "fixtures"
FIXTURES_DIR.mkdir(parents=True, exist_ok=True)


def write_pdf(filename: str, pages: list[str]) -> None:
    doc = pymupdf.open()
    for text in pages:
        page = doc.new_page()
        page.insert_text((54, 72), text, fontsize=11)
    doc.save(FIXTURES_DIR / filename)
    doc.close()


if __name__ == "__main__":
    write_pdf(
        "college_algo_notes.pdf",
        [
            (
                "CS201 Algorithms Lecture 1: Graph Shortest Paths\n\n"
                "Dijkstra's algorithm finds single-source shortest paths in graphs with non-negative edge weights.\n"
                "Using a binary min-heap priority queue, Dijkstra's algorithm runs in O((V + E) log V) time.\n"
                "Bellman-Ford handles negative edge weights in O(V * E) time and detects negative cycles."
            ),
            (
                "CS201 Algorithms Lecture 2: Dynamic Programming\n\n"
                "Dynamic programming solves overlapping subproblems with optimal substructure.\n"
                "The 0/1 Knapsack problem runs in O(n * W) pseudo-polynomial time using bottom-up tabulation."
            ),
        ],
    )

    write_pdf(
        "paper_flashattention.pdf",
        [
            (
                "FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness\n\n"
                "Problem: Standard self-attention materializes the N x N attention matrix in slow GPU HBM, "
                "causing quadratic O(N^2) memory traffic.\n"
                "Methodology: FlashAttention uses tiling and online softmax inside fast GPU SRAM to fuse "
                "attention operations without materializing the full N x N matrix in HBM.\n"
                "Dataset: Evaluated on GPT-2 language modeling (OpenWebText) and Long-Range Arena (LRA).\n"
                "Results: Achieves up to 3x wall-clock speedup on GPT-2 and 15% end-to-end training speedup on BERT-large.\n"
                "Limitations: Requires writing custom fused CUDA kernels tailored to specific GPU SRAM sizes."
            )
        ],
    )

    write_pdf(
        "paper_lora.pdf",
        [
            (
                "LoRA: Low-Rank Adaptation of Large Language Models\n\n"
                "Problem: Full fine-tuning of 175B-parameter models like GPT-3 creates prohibitively large "
                "checkpoint storage and optimizer memory footprints.\n"
                "Methodology: LoRA freezes pretrained Transformer weights and injects trainable rank-decomposition "
                "matrices (A and B with rank r << d) into attention projections.\n"
                "Dataset: Evaluated on GLUE, E2E NLG Challenge, WebNLG, and WikiSQL.\n"
                "Results: Reduces trainable parameters by 10,000x and GPU memory by 3x on GPT-3 175B with zero inference latency.\n"
                "Limitations: Batching multiple tasks with different LoRA adapters simultaneously requires extra routing."
            )
        ],
    )
    print("Generated E2E PDF fixtures in", FIXTURES_DIR)
