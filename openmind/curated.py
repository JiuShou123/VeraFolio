from typing import NotRequired, TypedDict
from uuid import UUID


class Citation(TypedDict):
    document_id: NotRequired[UUID]
    document: str
    page: int
    page_text: str
    passage: str


class QueueDiagram(TypedDict):
    path: list[int]
    rear: int
    captions: list[str]
    notes: list[str]


DIAGRAM: QueueDiagram = {
    "path": [6, 7, 0],
    "rear": 1,
    "captions": ["队内", "待写", "空闲", "空闲", "空闲", "保留", "队头", "队内"],
    "notes": ["队头是第一个有效位置。", "再走一格，绕回下标 0。", "下一格是 rear，在这里停止。"],
}

TAIL_DIAGRAM: QueueDiagram = {
    "path": [6, 7, 0, 1],
    "rear": 1,
    "captions": ["队内", "队尾", "空闲", "空闲", "空闲", "保留", "队头", "队内"],
    "notes": [
        "从队头元素开始计数。",
        "再走一格，绕回下标 0。",
        "下标 0 之后还有一个元素。",
        "rear 所指的队尾元素也要计入。",
    ],
}


PAGES = {
    1: (
        "线性表可以限制插入和删除发生的位置。",
        "栈只允许在栈顶插入和删除，遵循后进先出。队列在队尾插入、队头删除，遵循先进先出。",
        "判断输出次序时，要先辨清允许操作的是哪一端。",
    ),
    2: (
        "本讲义用长度为 N 的数组表示循环队列，front 指向队头元素，rear 指向下一个写入位置。",
        "下标 i 的后继为 (i + 1) mod N。由 front 前进到 rear 所跨过的格数，即 (rear − front + N) mod N，是队列的长度。",
    ),
    3: (
        "若没有额外的计数器，队满和队空都可能出现两指针重合的情形。",
        "约定留出一个空位，则 front = rear 表示队空，(rear + 1) mod N = front 表示队满。有效容量为 N − 1。",
    ),
    4: ("两个栈共用一个数组，从两端向中间增长。两栈顶下标相邻时，中间已没有可分配的空间。",),
}


def citation(page: int, paragraph: int) -> Citation:
    return {
        "document": "OpenMind 数据结构讲义",
        "page": page,
        "page_text": "\n".join(PAGES[page]),
        "passage": PAGES[page][paragraph - 1],
    }


CARDS = [
    {
        "topic": "进出顺序",
        "title": "栈和队列，谁先离开？",
        "body": "想象一摞书和一列等车的人。书从顶端放，也从顶端取。排队时，新人站在队尾，队头的人先上车。判断顺序，先看入口和出口。",
        "formula": "依次加入 A、B、C",
        "comparison": [["栈", "后进先出", "CBA"], ["队列", "先进先出", "ABC"]],
        "citation": citation(1, 2),
    },
    {
        "topic": "指针回绕",
        "title": "队尾走到尽头，下一格在哪？",
        "body": "把数组首尾相接。front 指向最先出队的元素，rear 指向下一次写入的空位。写完最后一格，rear 就会绕回下标 0。",
        "formula": "rear ← (rear + 1) mod N",
        "citation": citation(2, 1),
    },
    {
        "topic": "队列长度",
        "title": "跨过下标 0，队长怎么算？",
        "body": "从 front 出发，走到 rear 前停下。图中的有效下标依次是 6、7、0，共 3 个元素。下标 1 还没有写入，不计入队长。",
        "formula": "(rear − front + N) mod N",
        "citation": citation(2, 2),
    },
    {
        "topic": "判空判满",
        "title": "为什么要留一个空位？",
        "body": "两指针重合时，约定队列为空。为避免装满一圈后再次重合，让 rear 永远停在追上 front 的前一步。长度为 8 的数组最多装 7 项。",
        "formula": "(rear + 1) mod N = front",
        "citation": citation(3, 2),
    },
]

STEPS = [
    "把 1、2、3 依次叠成一摞，只能从顶端拿，出栈顺序就是 3、2、1。换成排队，先到的 1 先走，出队顺序是 1、2、3。",
    "从下标 7 向前走一步，本应到 8，可数组只有 0 到 7。减去一圈的长度 8，便回到 0。写成取模运算就是 (7 + 1) mod 8 = 0。",
    "把环从队头剪开。从 6 到数组末尾有 8 − 6 = 2 格，从 0 到队尾前有 1 格，合计 3 格。加上 8 再取模，正好统一了跨界与未跨界的情况。",
    "设 front = 6，rear = 5。若再写入一项，rear 就会前进到 6，和空队列的指针完全相同。因此保留这一格，最多存 7 项。",
]

QUESTIONS = [
    {
        "id": "stack-order",
        "verification_status": "curated",
        "topic": "栈的先进后出",
        "prompt": "空栈依次压入 甲、乙、丙，随后连续出栈。出栈顺序是？",
        "options": ["丙、乙、甲", "甲、乙、丙", "乙、甲、丙", "丙、甲、乙"],
        "answer": "A",
        "explanation": "丙最后入栈，位于栈顶。先取丙，再取乙，最后取甲。",
        "citation": citation(1, 2),
    },
    {
        "id": "queue-empty",
        "verification_status": "curated",
        "topic": "循环队列判空",
        "prompt": "循环队列保留一个空位，front 指向队头，rear 指向下一写入位。何时队空？",
        "options": ["rear = 0", "front = rear", "front = 0", "(rear + 1) mod N = front"],
        "answer": "B",
        "explanation": "队头与下一写入位重合时，没有等待出队的元素，所以 front = rear。",
        "citation": citation(3, 2),
    },
    {
        "id": "queue-full",
        "verification_status": "curated",
        "topic": "循环队列判满",
        "prompt": "用长度为 N 的数组实现循环队列，保留一个空位。front 指向队头，rear 指向下一写入位。何时队满？",
        "options": [
            "front = rear",
            "(rear + 2) mod N = front",
            "(front + 1) mod N = rear",
            "(rear + 1) mod N = front",
        ],
        "answer": "D",
        "explanation": "再写一个元素就会让 rear 追上 front，与队空混淆。因此提前一格判满。",
        "citation": citation(3, 2),
    },
    {
        "id": "shared-stack",
        "verification_status": "curated",
        "topic": "共享栈",
        "prompt": "两个栈从数组两端相向增长，top1、top2 分别指向各自栈顶。何时共享栈满？",
        "options": ["top1 = top2", "top1 = 0", "top1 + 1 = top2", "top1 + 2 = top2"],
        "answer": "C",
        "explanation": "两栈顶相邻时没有空位，即 top1 + 1 = top2。",
        "citation": citation(4, 1),
    },
    {
        "id": "queue-length",
        "verification_status": "curated",
        "topic": "循环队列长度",
        "prompt": "循环队列的数组长度为 8，留一个空位。front = 6 指向队头，rear = 1 指向下一写入位。队内有几个元素？",
        "options": ["2", "3", "4", "5"],
        "answer": "B",
        "explanation": "沿出队顺序，占用的位置是 6、7、0。下一个写入位置 1 不计入。队列长度为 (rear − front + N) mod N = (1 − 6 + 8) mod 8 = 3。",
        "citation": citation(2, 2),
    },
]

TAIL_ANSWERS = {
    ("queue-empty", "循环队列判空"): (
        "(rear + 1) mod N = front",
        "队尾的下一格是写入位。它与队头重合时队空，因此 (rear + 1) mod N = front。",
    ),
    ("queue-full", "循环队列判满"): (
        "(rear + 2) mod N = front",
        "队尾之后只剩一个保留空位，再往前一格就是队头，因此 (rear + 2) mod N = front。",
    ),
    ("queue-length", "循环队列长度"): (
        "4",
        "队尾元素也计入队长。下标依次是 6、7、0、1，队长为 (1 − 6 + 1 + 8) mod 8 = 4。",
    ),
}

REAR_TOPICS = {topic for _, topic in TAIL_ANSWERS}

TAIL_CARDS = [
    {
        "body": "front 指向队头元素，rear 指向队尾元素。入队时先把 rear 前移一格，再在新位置写入。",
        "formula": "rear ← (rear + 1) mod N",
    },
    {
        "body": "从 front 数到 rear，两端都算。图中下标依次是 6、7、0、1，共 4 个元素。",
        "formula": "(rear − front + 1 + N) mod N",
    },
    {
        "body": "队尾之后是下一写入位。它与队头重合表示队空，再往前一格才和队头重合就表示队满。",
        "formula": "(rear + 2) mod N = front",
    },
]

TAIL_STEPS = [
    STEPS[0],
    "队尾在下标 7 时，下一次入队先计算 (7 + 1) mod 8 = 0，再把新元素放在下标 0。",
    "从队头数到队尾，依次是 6、7、0、1。队尾也占一格，跨过的格数要加 1，得到 4。",
    "设 front = 6，rear = 4。下标 5 是唯一留下的空位，(4 + 2) mod 8 = 6，队列已满。",
]
