from typing import NotRequired, TypedDict
from uuid import UUID

SEED_COVERAGE = {"数据结构": ["栈与队列"], "计算机组成原理": [], "操作系统": [], "计算机网络": []}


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
    "captions": ["队内", "写入位", "空闲", "空闲", "空闲", "保留", "队头", "队内"],
    "notes": ["计数包含队头元素。", "末下标的后继为 0。", "rear 指向下一写入位，计数在其前一位停止。"],
}

TAIL_DIAGRAM: QueueDiagram = {
    "path": [6, 7, 0, 1],
    "rear": 1,
    "captions": ["队内", "队尾", "空闲", "空闲", "空闲", "保留", "队头", "队内"],
    "notes": [
        "计数包含队头元素。",
        "末下标的后继为 0。",
        "下标 0 的后继为队尾，仍有一个元素未计入。",
        "rear 指向队尾，计入队尾元素后停止。",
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
        "diagram_type": "circular_queue",
        "title": "栈与队列的输出顺序",
        "body": "栈在栈顶插入和删除元素。队列在队尾插入元素，在队头删除元素。若全部插入后再依次删除，栈按逆序输出，队列按原序输出。",
        "formula": "依次加入 A、B、C",
        "comparison": [["栈", "后进先出", "CBA"], ["队列", "先进先出", "ABC"]],
        "citation": citation(1, 2),
    },
    {
        "topic": "指针回绕",
        "diagram_type": "circular_queue",
        "title": "循环队列的入队与指针回绕",
        "body": "front 指向队头元素，rear 指向下一写入位。入队时先写入元素，再更新 rear。写入数组末位后，rear 回绕至下标 0。",
        "formula": "rear ← (rear + 1) mod N",
        "citation": citation(2, 1),
    },
    {
        "topic": "队列长度",
        "diagram_type": "circular_queue",
        "title": "跨越下标 0 时的队列长度",
        "body": "队长等于从 front 到 rear 的循环距离。数组末段（下标 6、7）和首段（下标 0）共 3 个元素。下一写入位 1 不计入队长。",
        "formula": "(rear − front + N) mod N",
        "citation": citation(2, 2),
    },
    {
        "topic": "判空判满",
        "diagram_type": "circular_queue",
        "title": "保留一个空位时的判空与判满",
        "body": "两指针重合表示队空。为区分队空与队满，保留一个空位。rear 的后继为 front 时队满。长度为 8 的数组有效容量为 7。",
        "formula": "(rear + 1) mod N = front",
        "citation": citation(3, 2),
    },
]

STEPS = [
    "依次插入 1、2、3 后，栈从最后插入的元素开始删除，出栈顺序为 3、2、1。队列从最先插入的 1 开始删除，出队顺序为 1、2、3。",
    "下标 7 加一得到 8，超出下标范围 0 至 7。对数组长度 8 取模，后继下标回绕至 0，即 (7 + 1) mod 8 = 0。",
    "队头下标为 6，末段长度为 8 − 6 = 2。首段从下标 0 起，长度为 1，合计 3。指针差加上 8 后取模，跨界与未跨界均适用。",
    "设 front = 6，rear = 5。若再入队一项，rear 将变为 6，与队空时的指针关系相同。因此该位置须留空，队列至多容纳 7 项。",
]

QUESTIONS = [
    {
        "id": "stack-order",
        "verification_status": "curated",
        "topic": "栈的先进后出",
        "prompt": "空栈依次压入 甲、乙、丙，随后连续出栈。出栈顺序是？",
        "options": ["丙、乙、甲", "甲、乙、丙", "乙、甲、丙", "丙、甲、乙"],
        "answer": "A",
        "explanation": "栈按后进先出顺序删除元素。丙最后入栈，故出栈顺序为丙、乙、甲。",
        "citation": citation(1, 2),
    },
    {
        "id": "queue-empty",
        "verification_status": "curated",
        "topic": "循环队列判空",
        "prompt": "循环队列保留一个空位，front 指向队头，rear 指向下一写入位。何时队空？",
        "options": ["rear = 0", "front = rear", "front = 0", "(rear + 1) mod N = front"],
        "answer": "B",
        "explanation": "保留一个空位时，队头与下一写入位重合表示队空，即 front = rear。",
        "citation": citation(3, 2),
    },
    {
        "id": "queue-full",
        "diagram_type": "reserved_slot",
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
        "explanation": "保留一个空位时，rear 的后继与 front 重合表示队满。若再入队一个元素，两指针将重合，无法区分队满与队空。",
        "citation": citation(3, 2),
    },
    {
        "id": "shared-stack",
        "verification_status": "curated",
        "topic": "共享栈",
        "prompt": "两个栈从数组两端相向增长，top1、top2 分别指向各自栈顶。何时共享栈满？",
        "options": ["top1 = top2", "top1 = 0", "top1 + 1 = top2", "top1 + 2 = top2"],
        "answer": "C",
        "explanation": "两栈相向增长。两栈顶之间无空位时共享栈满，即 top1 + 1 = top2。",
        "citation": citation(4, 1),
    },
    {
        "id": "queue-length",
        "diagram_type": "circular_queue",
        "verification_status": "curated",
        "topic": "循环队列长度",
        "prompt": "循环队列的数组长度为 8，留一个空位。front = 6 指向队头，rear = 1 指向下一写入位。队内有几个元素？",
        "options": ["2", "3", "4", "5"],
        "answer": "B",
        "explanation": "有效下标为 6、7、0，下一写入位 1 不计入队长。队列长度为 (rear − front + N) mod N = (1 − 6 + 8) mod 8 = 3。",
        "citation": citation(2, 2),
    },
]


ESTIMATES = {
    "循环队列长度": 5,
    "循环队列判满": 3,
    "循环队列判空": 3,
    "栈的先进后出": 3,
    "共享栈": 3,
}

SAMPLE_CANDIDATES = [
    {
        "topic": "栈的先进后出",
        "parent_id": "stack-order",
        "prompt": "空栈从小到大压入 1 到 12，弹出 4 项，再依次压入 13、14。接下来连续出栈，第 3 项是多少？",
        "options": ["7", "8", "9", "10"],
        "answer": "B",
        "hints": [
            "先看最后压入的两项会何时离开。",
            "弹出 14 和 13 后，栈顶回到最初弹出 4 项时的位置。",
        ],
        "explanation": "原先的 12、11、10、9 已弹出。14 和 13 先离开，第 3 项就是 8。",
        "script": "print(12 - 4)",
    },
    {
        "topic": "共享栈",
        "parent_id": "shared-stack",
        "prompt": "共享栈两栈顶在下标 3 和 10。若右栈还需压入 2 项，左栈现在最多能压入几项？",
        "options": ["2", "3", "4", "5"],
        "answer": "C",
        "hints": ["只数两个栈顶之间的空格。", "下标 4 到 9 都可用，先给右栈留下两格。"],
        "explanation": "共有 10 − 3 − 1 = 6 个空格。预留 2 格后，左栈还能压入 4 项。",
    },
]

VARIANTS = [
    {
        "id": "queue-length-rear",
        "variant": True,
        "verification_status": "curated",
        "topic": "循环队列长度",
        "prompt": "长度为 10 的循环队列留一格。队头 front = 8，队内有 4 个元素，下一写入位 rear 是多少？",
        "options": ["0", "1", "2", "3"],
        "answer": "C",
        "hints": ["先在环上找出起点和移动方向。", "从 8 出发，走两格后回到 0，还要再走两格。"],
        "explanation": "占用 8、9、0、1 四格。下一写入位 rear = (8 + 4) mod 10 = 2。",
        "citation": citation(2, 2),
    },
    {
        "id": "queue-length-front",
        "variant": True,
        "verification_status": "curated",
        "topic": "循环队列长度",
        "prompt": "循环队列数组长 12，留一格，下一写入位 rear = 3，现有 5 项。队头 front 在哪一格？",
        "options": ["10", "8", "9", "11"],
        "answer": "A",
        "hints": ["从下一个写入位倒着走。", "从 3 退到 0 用了三步，还有两步。"],
        "explanation": "队头比下一写入位早 5 格，front = (3 − 5 + 12) mod 12 = 10。",
        "citation": citation(2, 2),
    },
    {
        "id": "queue-length-after-pop",
        "variant": True,
        "verification_status": "curated",
        "topic": "循环队列长度",
        "prompt": "数组长 9，留一格。队头 front = 7，下一写入位 rear = 3。出队两次后还剩几项？",
        "options": ["1", "2", "4", "3"],
        "answer": "D",
        "hints": ["出队只让队头前移。", "从 7 向前两步，新的队头落在下标 0。"],
        "explanation": "两次出队后 front = 0，rear 仍为 3，剩下下标 0、1、2 共 3 项。",
        "citation": citation(2, 2),
    },
    {
        "id": "queue-full-rear",
        "variant": True,
        "verification_status": "curated",
        "topic": "循环队列判满",
        "prompt": "长为 8 的循环队列留一格，队头 front = 0。队满时下一写入位 rear 是多少？",
        "options": ["0", "7", "6", "1"],
        "answer": "B",
        "hints": ["想象再写入一次，两个指针会怎样？", "从队头 0 倒退一格，注意跨越数组边界。"],
        "explanation": "rear 前进一格就会回到 0，所以它停在最后一格 7，保留此格不写入。",
        "citation": citation(3, 2),
    },
    {
        "id": "queue-full-push",
        "variant": True,
        "verification_status": "curated",
        "topic": "循环队列判满",
        "prompt": "长度 9 的循环队列留一格，队头在 3，下一写入位在 0。再入队几项后恰好满？",
        "options": ["0", "1", "3", "2"],
        "answer": "D",
        "hints": ["先找队满时不能再写入的位置。", "队头在 3，前一格 2 必须保留。"],
        "explanation": "下标 0、1 可以写入，下一写入位到达 2 后再前进就会碰到队头，故只能再入队 2 项。",
        "citation": citation(3, 2),
    },
    {
        "id": "queue-empty-pop",
        "variant": True,
        "verification_status": "curated",
        "topic": "循环队列判空",
        "prompt": "长为 6 的循环队列留一格，队头在 4，下一写入位在 1。连续出队几次后首次为空？",
        "options": ["1", "2", "3", "4"],
        "answer": "C",
        "hints": ["只移动队头，找到它与下一写入位重合的时刻。", "出队两次，队头从 4 经 5 到 0。"],
        "explanation": "出队时队头从 4 依次移到 5、0、1。第三次出队后两指针重合，队空。",
        "citation": citation(3, 2),
    },
    {
        "id": "stack-interleaved",
        "variant": True,
        "verification_status": "curated",
        "topic": "栈的先进后出",
        "prompt": "空栈先压入 1、2，弹出一次，再压入 3、4。下一次弹出的元素是？",
        "options": ["1", "2", "3", "4"],
        "answer": "D",
        "hints": ["每次只看栈顶。", "弹出一次后只剩 1，接着又有两个新元素压入。"],
        "explanation": "2 已弹出，此时从栈底到栈顶为 1、3、4，下一次从栈顶取出 4。",
        "citation": citation(1, 2),
    },
    {
        "id": "shared-stack-room",
        "variant": True,
        "verification_status": "curated",
        "topic": "共享栈",
        "prompt": "两个栈从数组两端向中间增长。当前栈顶下标分别是 2 和 7，还能共压入几项？",
        "options": ["5", "4", "6", "3"],
        "answer": "B",
        "hints": ["只数两栈顶之间的空格。", "下标 2 和 7 都已经被占用，先从 3 开始数。"],
        "explanation": "空位为 3、4、5、6 共 4 格，可分给任一栈。",
        "citation": citation(4, 1),
    },
    {
        "id": "queue-empty-wrap",
        "variant": True,
        "verification_status": "curated",
        "topic": "循环队列判空",
        "prompt": "数组长度 7，留一格。最后一个元素在下标 6，将它出队后，队头和下一写入位均在哪一格？",
        "options": ["6", "0", "1", "5"],
        "answer": "B",
        "hints": ["队头移到最后元素的下一格。", "下标从 0 开始，6 已经是最后一格。"],
        "explanation": "出队后队头前进到 (6 + 1) mod 7 = 0，与下一写入位相同。",
        "citation": citation(3, 2),
    },
    {
        "id": "queue-empty-pair",
        "variant": True,
        "verification_status": "curated",
        "topic": "循环队列判空",
        "prompt": "循环队列留一格，front 指队头，rear 指下一写入位。下列哪组 (front, rear) 是空队？",
        "options": ["(0, 2)", "(2, 0)", "(1, 2)", "(3, 3)"],
        "answer": "D",
        "hints": ["空队列没有任何待取的元素。", "逐组比较两个下标，不必检查它们是否为 0。"],
        "explanation": "只有 (3, 3) 的两个指针重合，空队不要求停在下标 0。",
        "citation": citation(3, 2),
    },
    {
        "id": "queue-full-capacity",
        "variant": True,
        "verification_status": "curated",
        "topic": "循环队列判满",
        "prompt": "一支循环队列必须能同时容纳 12 项，且留一个空位区分队空和队满。数组最短应有几格？",
        "options": ["13", "12", "11", "14"],
        "answer": "A",
        "hints": ["区分数组长度与能存的元素数。", "存满 12 项时还需要一个不能使用的位置。"],
        "explanation": "有效容量为 N − 1，至少需要 12 + 1 = 13 格。",
        "citation": citation(3, 2),
    },
    {
        "id": "stack-reverse",
        "variant": True,
        "verification_status": "curated",
        "topic": "栈的先进后出",
        "prompt": "三个字母依次压入空栈，全部压完才开始弹出，弹出顺序是 B、A、C。入栈顺序是？",
        "options": ["BAC", "ABC", "CAB", "CBA"],
        "answer": "C",
        "hints": ["由弹出顺序反推压入顺序。", "C 最后弹出，它最先入栈。"],
        "explanation": "从栈顶到栈底是 B、A、C，按从底到顶的顺序先压 C，再压 A，最后压 B。",
        "citation": citation(1, 2),
    },
    {
        "id": "stack-rest",
        "variant": True,
        "verification_status": "curated",
        "topic": "栈的先进后出",
        "prompt": "空栈压入 5、6、7、8 后弹出两项。此时栈顶元素是？",
        "options": ["5", "6", "7", "8"],
        "answer": "B",
        "hints": ["从最后压入的一端开始移除。", "先移走 8，再移走 7。"],
        "explanation": "8 和 7 先弹出，剩下的 5、6 中，6 更靠近栈顶。",
        "citation": citation(1, 2),
    },
    {
        "id": "shared-stack-left",
        "variant": True,
        "verification_status": "curated",
        "topic": "共享栈",
        "prompt": "共享栈的左栈向右增长。两栈恰好占满数组，右栈顶下标是 8。左栈顶下标是？",
        "options": ["7", "8", "6", "9"],
        "answer": "A",
        "hints": ["满时两栈顶之间不留空位。", "左栈顶应当紧挨 8 的左侧。"],
        "explanation": "左栈顶下标加一等于 8，所以它在下标 7。",
        "citation": citation(4, 1),
    },
    {
        "id": "shared-stack-pop",
        "variant": True,
        "verification_status": "curated",
        "topic": "共享栈",
        "prompt": "两栈从两端向内增长，原先数组已满。左栈弹出 3 项、右栈压入 1 项，共有几个空位？",
        "options": ["0", "1", "2", "3"],
        "answer": "C",
        "hints": ["两个栈共享同一片空闲区域。", "左栈释放三个空位，右栈使用了其中一格。"],
        "explanation": "释放 3 格又使用 1 格，两栈之间还剩 2 个空位。",
        "citation": citation(4, 1),
    },
]

TAIL_VARIANTS = {
    ("queue-length-rear", "循环队列长度"): (
        "长度为 10 的循环队列留一格。队头 front = 8，队内有 4 个元素，队尾元素 rear 在哪一格？",
        "1",
        ["从队头开始数，队头本身是第一项。", "下标 8、9、0 已经数了三项，还差一项。"],
        "队尾元素也计入队长，所以 rear = (8 + 4 − 1) mod 10 = 1。",
    ),
    ("queue-length-front", "循环队列长度"): (
        "循环队列数组长 12，留一格，队尾元素 rear = 3，现有 5 项。队头 front 在哪一格？",
        "11",
        ["把队尾算作第一项，倒着数。", "从 3 数到 0 已有四项，再倒退一格。"],
        "首尾都计入，队头比尾元素早四格。front = (3 − 4 + 12) mod 12 = 11。",
    ),
    ("queue-length-after-pop", "循环队列长度"): (
        "数组长 9，留一格。队头 front = 7，队尾元素 rear = 3。出队两次后还剩几项？",
        "4",
        ["出队只移动队头，首尾都计入。", "两次出队后，队头已从 7 绕回 0。"],
        "下标 0 到 3 都在队内，包括尾元素，一共 4 项。",
    ),
    ("queue-full-rear", "循环队列判满"): (
        "长为 8 的循环队列留一格，队头 front = 0。队满时队尾元素 rear 在哪一格？",
        "6",
        ["先确定保留空位。", "队头前一格 7 需要留空，尾元素紧挨它。"],
        "下标 7 是保留空位，最后一个有效元素在下标 6。",
    ),
    ("queue-full-push", "循环队列判满"): (
        "长度 9 的循环队列留一格，队头在 3，队尾元素在 0。再入队几项后恰好满？",
        "1",
        ["入队前先把尾指针向前移动一格。", "队头前的下标 2 必须保留。"],
        "下标 0 已占用，2 必须留空，只有下标 1 还能写入。",
    ),
    ("queue-full-capacity", "循环队列判满"): (
        "rear 指向队尾元素，循环队列必须能容纳 12 项，且留一个空位区分队空和队满。数组最短几格？",
        "13",
        ["区分数组长度和有效容量。", "尾元素之后仍要留一个空位。"],
        "12 个有效位置外还有 1 个保留位置，共 13 格。",
    ),
    ("queue-empty-pop", "循环队列判空"): (
        "长为 6 的循环队列留一格，队头在 4，队尾元素在 1。连续出队几次后首次为空？",
        "4",
        ["先找出队尾元素之后的空位。", "出队时队头从 4 起前移，直到落在下标 2。"],
        "下标 4、5、0、1 都有效。出队四次后队头到达尾元素之后的下标 2，队空。",
    ),
    ("queue-empty-wrap", "循环队列判空"): (
        "数组长度 7，留一格。rear 指向队尾元素，出队只移动 front。最后一项在 6，出队后 rear 在哪一格？",
        "6",
        ["看清楚题目问的是哪根指针。", "队头从 6 绕回 0，队尾指针没有前移。"],
        "出队只前移 front，rear 仍在 6。此时 (rear + 1) mod 7 = front，表示队空。",
    ),
    ("queue-empty-pair", "循环队列判空"): (
        "长度 3 的循环队列留一格，front 指向队头，rear 指向队尾元素。哪一组 (front, rear) 可能是空队？",
        "(0, 2)",
        ["判断队头是否在尾指针的后一格。", "仅有 0、1、2 三个下标，2 的后继是 0。"],
        "只有 (0, 2) 满足 (rear + 1) mod 3 = front，且下标都在范围内。",
    ),
}

TAIL_ANSWERS = {
    ("queue-empty", "循环队列判空"): (
        "(rear + 1) mod N = front",
        "rear 指向队尾元素。其后继与队头重合时队空，即 (rear + 1) mod N = front。",
    ),
    ("queue-full", "循环队列判满"): (
        "(rear + 2) mod N = front",
        "队满时，队尾与队头之间仅有一个保留空位。队尾的第二个后继为队头，即 (rear + 2) mod N = front。",
    ),
    ("queue-length", "循环队列长度"): (
        "4",
        "rear 指向队尾元素，故有效下标为 6、7、0、1。计入队尾后，队长为 (1 − 6 + 1 + 8) mod 8 = 4。",
    ),
}

REAR_TOPICS = {topic for _, topic in TAIL_ANSWERS}

TAIL_CARDS = [
    {
        "body": "front 指向队头元素，rear 指向队尾元素。入队时先更新 rear，再向新位置写入元素。",
        "formula": "rear ← (rear + 1) mod N",
    },
    {
        "body": "非空队列中，队头与队尾均计入队长。数组末段（下标 6、7）与首段（下标 0、1）共 4 个元素。",
        "formula": "(rear − front + 1 + N) mod N",
    },
    {
        "body": "rear 的后继为下一写入位。该位置与 front 重合时队空。下一写入位的后继与 front 重合时队满。",
        "formula": "(rear + 2) mod N = front",
    },
]

TAIL_STEPS = [
    STEPS[0],
    "队尾下标为 7。入队时先计算后继下标 (7 + 1) mod 8 = 0，再将元素写入下标 0。",
    "下标 6、7、0、1 对应从队头到队尾的有效位置。指针的循环距离加 1 即为元素数，故队长为 4。",
    "设 front = 6，rear = 4。下标 5 为保留空位。由 (4 + 2) mod 8 = 6 可知，该空位的后继为队头，故队满。",
]
