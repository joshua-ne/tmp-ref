import random
import math

# 一个简单的越南语“词库”，你可以根据需要自己扩充/替换
VIET_WORDS = [
    "kích", "thước", "kiểm", "tra", "chính", "xác", "an", "toàn", "máy",
    "thiết", "bị", "chất", "lượng", "cẩn", "thận", "quan", "trọng",
    "bề", "mặt", "dung", "sai", "lắp", "ráp", "hướng", "dẫn", "cảnh", "báo",
    "đặc", "biệt", "nội", "dung", "tham", "chiếu", "sản", "phẩm"
]


def is_chinese(ch: str) -> bool:
    """判断一个字符是否为常用中文汉字（CJK Unified Ideographs 基本区）"""
    return '\u4e00' <= ch <= '\u9fff'


def mock_zh_to_vi(text: str, factor: float = 0.75, seed: int | None = None) -> str:
    """
    将字符串中的中文用随机越南语单词替代，英文和其他符号保持不变。

    参数：
        text   : 输入字符串（可包含中文、英文、标点等）
        factor : 膨胀系数。n 个中文汉字 -> ceil(n * factor) 个越南语单词
        seed   : 随机种子（可选）。固定后每次结果一致，方便调试/排版测试。

    返回：
        替换后的字符串
    """
    if seed is not None:
        random.seed(seed)

    result_parts: list[str] = []
    i = 0
    length = len(text)

    while i < length:
        ch = text[i]
        if is_chinese(ch):
            # 收集一段连续中文
            start = i
            while i < length and is_chinese(text[i]):
                i += 1
            chinese_segment = text[start:i]
            n_chars = len(chinese_segment)

            # 根据膨胀系数计算需要生成的越南语词数
            n_words = max(1, int(math.ceil(n_chars * factor)))

            # 随机挑选越南语单词并用空格拼接
            words = [random.choice(VIET_WORDS) for _ in range(n_words)]
            vi_segment = " ".join(words)

            result_parts.append(vi_segment)
        else:
            # 非中文字符原样保留
            result_parts.append(ch)
            i += 1

    return "".join(result_parts)


if __name__ == "__main__":
    s = '标注" ▼ "的尺寸必须重点检验 I have a dream'
    out = mock_zh_to_vi(s, factor=1.3, seed=42)
    print(out)
