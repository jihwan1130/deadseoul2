"""Create a one-page, player-facing guide for the current DEAD:SEOUL build."""

from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "output" / "pdf" / "DEAD_SEOUL_플레이_안내.pdf"
DEST.parent.mkdir(parents=True, exist_ok=True)

pdfmetrics.registerFont(TTFont("Malgun", "C:/Windows/Fonts/malgun.ttf"))
pdfmetrics.registerFont(TTFont("MalgunBold", "C:/Windows/Fonts/malgunbd.ttf"))

W, H = A4
INK = colors.HexColor("#182331")
MUTED = colors.HexColor("#536174")
NAVY = colors.HexColor("#172536")
TEAL = colors.HexColor("#006F75")
PALE = colors.HexColor("#F1F5F6")
LINE = colors.HexColor("#D7E0E5")
c = canvas.Canvas(str(DEST), pagesize=A4)
c.setTitle("DEAD:SEOUL 플레이 안내")
c.setAuthor("DEAD:SEOUL")


def write(x, y, value, size=10, bold=False, color=INK):
    c.setFillColor(color)
    c.setFont("MalgunBold" if bold else "Malgun", size)
    c.drawString(x, y, value)


def heading(y, value):
    c.setFillColor(TEAL)
    c.roundRect(42, y - 1, 4, 16, 2, fill=1, stroke=0)
    write(55, y, value, 12, True)


def line(y):
    c.setStrokeColor(LINE)
    c.setLineWidth(0.7)
    c.line(42, y, W - 42, y)


# Header
c.setFillColor(NAVY)
c.rect(0, H - 117, W, 117, fill=1, stroke=0)
write(42, H - 55, "DEAD:SEOUL", 23, True, colors.white)
write(43, H - 82, "현재 플레이 안내", 14, True, colors.HexColor("#A5D7D9"))
write(43, H - 105, "3D 생존·탐색 게임  |  지하철 객차에서 시작해 역사를 탐색합니다.", 9, False, colors.white)

# Controls
heading(693, "기본 조작")
controls = [
    ("WASD / 방향키", "이동", "Shift", "달리기"),
    ("C (누르고 있기)", "몸을 낮춰 조용히 걷기", "Space", "점프"),
    ("Q", "공격", "E", "줍기·수색·문 열기 등 상호작용"),
    ("O", "후레쉬 켜기·끄기", "Tab", "가방 열기·닫기"),
    ("Esc", "일시정지 / 창 닫기", "가방 메뉴", "아이템 사용·장착·제작"),
]
for i, (k1, v1, k2, v2) in enumerate(controls):
    top = 670 - i * 25
    if i % 2 == 0:
        c.setFillColor(PALE)
        c.roundRect(42, top - 8, W - 84, 23, 3, fill=1, stroke=0)
    write(51, top, k1, 9, True, TEAL)
    write(165, top, v1, 9)
    write(315, top, k2, 9, True, TEAL)
    write(380, top, v2, 9)

# Play sequence
heading(526, "플레이 진행")
steps = [
    ("1", "객차에서 시작", "앞쪽 비상 하차 안내문을 E로 확인합니다."),
    ("2", "탈출 도구 확보", "좌측 상단 두 번째 의자 아래에서 쇠지렛대를 줍습니다."),
    ("3", "감염자 제압", "Q로 객차의 감염자를 쓰러뜨립니다. 시체를 수색해 방어구를 얻을 수 있습니다."),
    ("4", "3번 출입문 개방", "1·2번 문은 잔해로 막혀 있습니다. 3번 문 앞에서 E로 쇠지렛대를 사용합니다."),
    ("5", "역사 탐색", "승강장으로 내린 뒤 중앙 계단을 올라가 식량과 생존 물자를 찾습니다."),
]
for i, (number, label, detail) in enumerate(steps):
    y = 498 - i * 42
    c.setFillColor(TEAL)
    c.circle(52, y + 2, 10, fill=1, stroke=0)
    write(49, y - 2, number, 9, True, colors.white)
    write(70, y + 5, label, 10, True)
    write(70, y - 12, detail, 9, False, MUTED)

# Map, deliberately schematic rather than an image.
line(302)
heading(277, "맵 구성")
write(43, 251, "지하철 객차  →  3번 출입문  →  승강장  →  중앙 계단  →  역사 대합실", 10, True)
write(43, 229, "대합실 서쪽: 편의점   |   동쪽: 물품 보관소·정비 창고", 9.5)

line(208)
heading(183, "생존과 탐색")
write(43, 156, "• 체력·수분·포만감을 확인하며 이동합니다. 체력이 0이 되면 다시 시도해야 합니다.", 9.5)
write(43, 135, "• 물품 앞에서 E로 수색하고, Tab 가방에서 음식·음료를 사용하거나 장비를 착용합니다.", 9.5)
write(43, 114, "• 가방의 ‘제작’에서 모은 재료로 무기와 붕대를 만들 수 있습니다.", 9.5)
write(43, 93, "• 감염자는 소리와 시야에 반응합니다. C로 몸을 낮춰 이동할 수 있습니다.", 9.5)

line(72)
write(43, 53, "현재 구현 기준 · 플레이어용 요약", 8, False, MUTED)
write(W - 75, 53, "1 / 1", 8, False, MUTED)
c.save()
print(DEST)
