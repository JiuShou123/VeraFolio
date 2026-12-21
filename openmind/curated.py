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
}


def citation(page: int, paragraph: int) -> dict:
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
        "prompt": "空栈依次压入 甲、乙、丙，随后连续出栈。出栈顺序是？",
        "options": ["丙、乙、甲", "甲、乙、丙", "乙、甲、丙", "丙、甲、乙"],
    },
    {
        "id": "queue-order",
        "prompt": "空队列依次入队 3、5，出队一次，再入队 7。此时队头元素是？",
        "options": ["3", "5", "7", "队列已空"],
    },
    {
        "id": "queue-wrap",
        "prompt": "长度为 10 的循环队列中，rear 指向下一写入位。若 rear = 9，成功入队后 rear 是？",
        "options": ["8", "9", "0", "1"],
    },
    {
        "id": "queue-length",
        "prompt": "数组长度为 12，保留一个空位。front = 9 指向队头，rear = 2 指向下一写入位。队长是？",
        "options": ["7", "4", "5", "6"],
    },
    {
        "id": "queue-full",
        "prompt": "用长度为 N 的数组实现循环队列，保留一个空位。front 指向队头，rear 指向下一写入位。何时队满？",
        "options": [
            "front = rear",
            "rear = N − 1",
            "(front + 1) mod N = rear",
            "(rear + 1) mod N = front",
        ],
    },
]
