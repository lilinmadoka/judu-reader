"""Plot the mapped and determinable test split from accuracy-coverage.csv."""
import csv
from pathlib import Path
import sys

import matplotlib
matplotlib.use("Agg")
from matplotlib import pyplot as plt
from matplotlib.ticker import PercentFormatter


def main(source, target):
    with Path(source).open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream))
    fig, ax = plt.subplots(figsize=(8.6, 4.8), layout="constrained")
    methods = {
        "specialized": ("Specialized WSD", "#2556a7", "o"),
        "gloss": ("Gloss overlap", "#647146", "s"),
        "reranker-fp32": ("Ettin 17M FP32", "#af583c", "D"),
        "reranker-int8": ("Ettin 17M int8", "#77508c", "^"),
    }
    for method, (label, color, marker) in methods.items():
        points = sorted(
            (float(row["coverage"]), float(row["precision"]))
            for row in rows
            if row["method"] == method and row["split"] == "test_mapped" and row["precision"]
        )
        x, y = zip(*points)
        ax.plot(x, y, color=color, marker=marker, markersize=4, linewidth=1.5, label=label)
    ax.axhline(.95, color="#777777", linewidth=1, linestyle="--", label="95% research target")
    ax.set(title="Word sense disambiguation: accuracy vs. coverage",
           xlabel="Coverage among 155 mapped test cases", ylabel="Accuracy among accepted cases",
           xlim=(0, 1.02), ylim=(0, 1.02))
    ax.xaxis.set_major_formatter(PercentFormatter(1))
    ax.yaxis.set_major_formatter(PercentFormatter(1))
    ax.grid(alpha=.18)
    ax.legend(loc="lower left", frameon=False, ncol=2)
    fig.savefig(target, dpi=160)


if __name__ == "__main__":
    main(*sys.argv[1:])
