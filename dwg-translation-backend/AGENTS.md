# Notes for agents

- When documenting or logging backslash-heavy sequences (e.g., `\U+XXXX`, `\M+XXXX`), prefer raw strings (`r"""..."```) or double escaping to avoid Python Unicode escape errors. Avoid embedding such patterns in non-raw docstrings.
