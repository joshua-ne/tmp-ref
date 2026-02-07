import re

# MIF 编码页映射
MIF_CODEPAGES = {
    '1': 'shift_jis',
    '2': 'big5',
    '3': 'cp949',
    '4': 'johab',
    '5': 'gb2312',
}


def decode_mif_text(text):
    # 同时匹配 \M+1234 或 \\M+1234 和 \U+XXXX 或 \\U+XXXX
    pattern = re.compile(
        r'(\\{1,2})M\+([1-5])([0-9A-Fa-f]{4})|(\\{1,2})U\+([0-9A-Fa-f]{4})'
    )

    def repl(m):
        if m.group(1):  # \M+ 形式
            slash = m.group(1)
            codepage = m.group(2)
            hexbytes = m.group(3)
            raw = bytes.fromhex(hexbytes)
            encoding = MIF_CODEPAGES.get(codepage)
            try:
                return raw.decode(encoding)
            except Exception:
                return slash + 'M+' + codepage + hexbytes  # 保留原样
        elif m.group(4):  # \U+ 形式
            hexcode = m.group(5)
            try:
                return chr(int(hexcode, 16))
            except Exception:
                return m.group(4) + 'U+' + hexcode
        return m.group(0)

    return pattern.sub(repl, text)
