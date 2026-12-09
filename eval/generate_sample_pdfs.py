"""Generate 2 realistic multi-page sample PDFs in eval/data/ for RAG evaluation."""

from pathlib import Path
import pymupdf

DATA_DIR = Path(__file__).parent / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)


def create_pdf(filename: str, pages: list[str]) -> None:
    doc = pymupdf.open()
    for page_num, content in enumerate(pages, start=1):
        page = doc.new_page()
        header = f"{filename} | Page {page_num}"
        page.insert_text((54, 48), header, fontsize=9, color=(0.4, 0.4, 0.4))
        rect = pymupdf.Rect(54, 72, 540, 760)
        page.insert_textbox(rect, content, fontsize=11, lineheight=1.35)
    doc.save(DATA_DIR / filename)
    doc.close()


COLLEGE_PAGES = [
    (
        "CS301 Core Systems & Algorithms — Course Syllabus & Complexity\n\n"
        "Course Instructor: Dr. Elena Vance. Grading Breakdown: Midterm Exam accounts for 30%, "
        "Programming Labs account for 40%, and the Final Exam accounts for 30% of the course grade. "
        "Late lab submissions incur a 10% penalty per calendar day up to 3 days.\n\n"
        "Module 1 Review: Asymptotic Analysis. Master Theorem case 2 applies when f(n) = Theta(n^(log_b a)), "
        "yielding T(n) = Theta(n^(log_b a) * log n). Binary search requires O(log n) worst-case comparisons "
        "on a sorted random-access array of n elements."
    ),
    (
        "Module 2: Database Indexing & B+ Trees\n\n"
        "A B+ Tree stores all data record pointers exclusively in its leaf nodes, while internal nodes store "
        "only routing keys and child pointers to maximize fanout. Leaf nodes are linked sequentially in a "
        "doubly-linked list so range queries run efficiently without traversing back up the tree.\n\n"
        "Given page size 4096 bytes, 8-byte keys, and 6-byte child pointers, each internal node fits up to "
        "292 keys. Lookup, insertion, and deletion in a B+ Tree of order m with N records all take O(log_m N) disk I/Os."
    ),
    (
        "Module 3: ACID Transactions & Concurrency Control\n\n"
        "ACID stands for Atomicity, Consistency, Isolation, and Durability. Write-Ahead Logging (WAL) guarantees "
        "Atomicity and Durability by writing REDO and UNDO log records to stable disk before dirty buffer pages "
        "are flushed. Under ARIES recovery, the three phases run in exact order: Analysis, Redo, and Undo.\n\n"
        "Strict Two-Phase Locking (Strict 2PL) holds all exclusive write locks until transaction commit or abort, "
        "preventing cascading aborts. Multi-Version Concurrency Control (MVCC) lets readers access a consistent "
        "snapshot timestamp without blocking concurrent writers."
    ),
    (
        "Module 4: Normalization & Functional Dependencies\n\n"
        "First Normal Form (1NF) eliminates repeating groups so every attribute holds atomic values. "
        "Second Normal Form (2NF) removes partial dependencies where a non-prime attribute depends on only part "
        "of a composite candidate key. Third Normal Form (3NF) removes transitive dependencies of non-prime "
        "attributes on candidate keys.\n\n"
        "Boyce-Codd Normal Form (BCNF) is strictly stronger than 3NF: for every non-trivial functional dependency "
        "X -> Y, X must be a superkey. Decomposition into BCNF is always lossless-join, though not always dependency-preserving."
    ),
    (
        "Module 5: Operating Systems Virtual Memory\n\n"
        "Virtual memory separates logical process addresses from physical RAM frames using multi-level page tables. "
        "The Translation Lookaside Buffer (TLB) is a fast hardware associative cache storing recent virtual-to-physical "
        "page translations. If TLB hit rate is 98%, TLB lookup takes 1 ns, and RAM access takes 100 ns, "
        "Effective Access Time (EAT) is 0.98 * 101 + 0.02 * 201 = 103 ns.\n\n"
        "Belady's Anomaly occurs in FIFO page replacement when allocating more physical frames paradoxically increases "
        "the number of page faults. LRU and Optimal page replacement satisfy the stack property and never suffer Belady's Anomaly."
    ),
    (
        "Module 6: Computer Networks & Graph Shortest Paths\n\n"
        "TCP congestion control uses Additive Increase Multiplicative Decrease (AIMD). During Slow Start, the "
        "congestion window cwnd doubles every RTT until reaching ssthresh, after which Congestion Avoidance grows "
        "cwnd linearly by 1 MSS per RTT. On a 3-duplicate-ACK loss event (Fast Retransmit), TCP Reno halves cwnd.\n\n"
        "Dijkstra's shortest-path algorithm uses a binary min-heap to achieve O((V + E) log V) runtime on graphs "
        "with non-negative edge weights. Bellman-Ford detects negative-weight cycles in O(V * E) time."
    ),
]


RESEARCH_PAGES = [
    (
        "Empirical Advances in Efficient Transformer Architectures & Inference (Survey Study)\n\n"
        "1. Introduction & Bottlenecks\n"
        "Autoregressive Transformer inference and long-context training face two distinct hardware bottlenecks: "
        "memory-bandwidth bound attention materialization during training/prefill, and KV-cache fragmentation plus "
        "model weight memory capacity during autoregressive token generation.\n\n"
        "2. FlashAttention-2 (Dao, 2023)\n"
        "Problem: Standard attention writes the quadratic N x N attention score matrix to slow GPU HBM. "
        "Methodology: FlashAttention-2 computes exact attention via block-wise tiling in fast on-chip GPU SRAM, "
        "reduces non-matmul FLOPs, and parallelizes across the sequence length dimension as well as batch/heads."
    ),
    (
        "2.2 FlashAttention-2 Benchmarks & Limitations\n\n"
        "Datasets: Evaluated on GPT-2 and 1.3B/2.7B parameter GPT-style models trained on OpenWebText with context "
        "lengths from 2K up to 16K tokens.\n"
        "Results: FlashAttention-2 achieves 2x speedup over FlashAttention-1 and reaches up to 225 TFLOPs/s on A100 GPUs "
        "(roughly 73% of theoretical peak matmul FLOPs). End-to-end GPT training achieves 2.8x speedup over standard PyTorch.\n"
        "Limitations: Requires architecture-specific CUDA/Triton kernels tuned for SRAM capacity and offers smaller "
        "gains during single-token autoregressive decoding where sequence length per step is 1."
    ),
    (
        "3. Parameter-Efficient Fine-Tuning: LoRA & QLoRA\n\n"
        "3.1 LoRA (Hu et al., 2021)\n"
        "Problem: Full fine-tuning of 175B-parameter models duplicates full optimizer states and checkpoint weights per task. "
        "Methodology: LoRA freezes pretrained weights W0 and injects trainable low-rank matrices B * A of rank r << d "
        "into Transformer attention projection layers (W_q and W_v).\n"
        "Results: On GPT-3 175B, LoRA reduces trainable parameters by 10,000x (from 175B down to ~18M) and cuts GPU memory "
        "by 3x while matching or exceeding full fine-tuning on WikiSQL, MNLI, and SAMSum. Merging B*A into W0 yields zero inference latency."
    ),
    (
        "3.2 QLoRA (Dettmers et al., 2023)\n\n"
        "Problem: Even with LoRA, storing a frozen 65B 16-bit base model requires over 130 GB of GPU VRAM.\n"
        "Methodology: QLoRA introduces three innovations: (1) 4-bit NormalFloat (NF4) information-theoretically optimal "
        "quantization for normally distributed weights, (2) Double Quantization (quantizing the quantization constants "
        "themselves, saving 0.37 bits per parameter), and (3) Paged Optimizers backed by NVIDIA unified memory.\n"
        "Datasets & Results: Fine-tuned Guanaco-65B on the OASST1 dataset using a single 48 GB GPU, achieving 99.3% "
        "of ChatGPT performance on the Vicuna benchmark. Limitations: 4-bit dequantization adds roughly 30% training latency overhead."
    ),
    (
        "4. Serving Optimization: PagedAttention / vLLM (Kwon et al., 2023)\n\n"
        "Problem: Existing LLM serving engines pre-allocate contiguous KV-cache buffers for maximum sequence length, "
        "wasting 60% to 80% of KV-cache memory due to internal and external fragmentation.\n"
        "Methodology: Inspired by OS virtual memory, PagedAttention partitions each request's KV cache into fixed-size "
        "non-contiguous KV blocks mapped via a per-sequence block table, enabling zero-waste copy-on-write sharing for beam search.\n"
        "Datasets & Results: Evaluated on ShareGPT and Alpaca traces with LLaMA-13B and LLaMA-65B. vLLM reduces KV-cache waste "
        "under 4% and delivers 2x to 4x higher serving throughput than FasterTransformer and Orca.\n"
        "Limitations: Block table lookup introduces minor kernel indirection overhead when sequence lengths are very short."
    ),
    (
        "5. Speculative Decoding (Leviathan et al., 2023) & Synthesis\n\n"
        "Problem: Autoregressive decoding generates one token per forward pass, underutilizing GPU compute due to weight-loading bandwidth.\n"
        "Methodology: A small fast draft model M_q generates gamma=4 to 5 candidate tokens, which the large target model M_p "
        "verifies in a single parallel forward pass via modified rejection sampling.\n"
        "Datasets & Results: Evaluated on T5-XXL (11B) using T5-small (60M) as draft model on WMT14 En-De and CNN/DailyMail, "
        "achieving 2.3x to 3.4x wall-clock speedup with mathematically identical output distribution.\n"
        "Limitations: Speedup drops on high-temperature open-ended generation where draft acceptance rate falls, and requires a compatible draft model."
    ),
]


if __name__ == "__main__":
    create_pdf("college_cs_syllabus_and_notes.pdf", COLLEGE_PAGES)
    create_pdf("research_efficient_transformers_survey.pdf", RESEARCH_PAGES)
    print("Created 2 sample PDFs in", DATA_DIR)
