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
    "设 front = 6，rear = 5。若再入队一项，rear 将变为 6，与队空时的指针关系相同。因此须保留当前 rear 所指的空位，队列至多容纳 7 项。",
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
            "确定最后入栈的两项各自的出栈次序。",
            "14 和 13 依次出栈后，栈顶恢复到首次弹出 4 项后的位置。",
        ],
        "explanation": "12、11、10、9 已出栈。再次出栈时，14 和 13 先后弹出，第 3 个出栈元素为 8。",
        "script": "print(12 - 4)",
    },
    {
        "topic": "共享栈",
        "parent_id": "shared-stack",
        "prompt": "共享栈两栈顶在下标 3 和 10。若右栈还需压入 2 项，左栈现在最多能压入几项？",
        "options": ["2", "3", "4", "5"],
        "answer": "C",
        "hints": ["计算两个栈顶之间的空位数。", "下标 4 至 9 可用，其中须为右栈预留两个位置。"],
        "explanation": "空位数为 10 − 3 − 1 = 6。为右栈预留 2 个位置后，左栈至多可再压入 4 项。",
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
        "hints": ["从队头下标沿出队方向计算下一写入位。", "从下标 8 前进两步至下标 0，尚需前进两步。"],
        "explanation": "下标 8、9、0、1 对应四个有效元素。下一写入位为 rear = (8 + 4) mod 10 = 2。",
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
        "hints": ["由下一写入位和队长反推队头下标。", "从下标 3 回退三步至下标 0，尚需回退两步。"],
        "explanation": "从下一写入位回退 5 个位置，得 front = (3 − 5 + 12) mod 12 = 10。",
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
        "hints": ["出队时仅更新队头指针。", "队头从下标 7 前进两步，回绕至下标 0。"],
        "explanation": "两次出队后 front = 0，rear 仍为 3。有效下标为 0、1、2，队长为 3。",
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
        "hints": ["根据保留一个空位的约定，判断队满时两指针的位置关系。", "队头下标为 0，其前一个位置须按数组长度回绕。"],
        "explanation": "队满时 rear 的后继为队头下标 0。其前驱为数组末下标 7，即保留空位。",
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
        "hints": ["由队头下标确定保留空位。", "队头下标为 3，其前驱下标 2 为保留空位。"],
        "explanation": "下标 0、1 可写入，下标 2 必须留空，故可再入队 2 项。",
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
        "hints": ["出队仅更新队头指针。判断队头何时与下一写入位重合。", "两次出队后，队头下标由 4 经 5 回绕至 0。"],
        "explanation": "队头下标从 4 依次变为 5、0、1。第三次出队后两指针首次重合，队列为空。",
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
        "hints": ["按操作顺序确定每次入栈和出栈后的栈顶元素。", "首次出栈后仅余 1，随后又有两个元素依次入栈。"],
        "explanation": "2 出栈后继续压栈，栈底至栈顶依次为 1、3、4，故下一个出栈元素为 4。",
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
        "hints": ["计算两栈顶之间的空位数。", "下标 2 和 7 均已占用，首个空位的下标为 3。"],
        "explanation": "下标 3、4、5、6 对应的空位由两栈共享，故共可再压入 4 项。",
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
        "hints": ["最后一个元素出队后，队头指针指向其后继。", "数组的起始下标为 0，末下标为 6。"],
        "explanation": "出队后队头下标为 (6 + 1) mod 7 = 0，与下一写入位重合。",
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
        "hints": ["根据指针定义区分队头与下一写入位。", "逐组比较两个下标是否相等。下标可取非 0 值。"],
        "explanation": "仅 (3, 3) 满足两指针重合的条件。判空与下标是否为 0 无关。",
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
        "hints": ["区分数组长度与有效容量。", "容纳 12 项时，数组仍须保留一个空位。"],
        "explanation": "有效容量为 N − 1，故数组的最小长度为 12 + 1 = 13。",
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
        "hints": ["按后进先出规则反推入栈顺序。", "C 最后出栈，故最先入栈。"],
        "explanation": "栈顶至栈底依次为 B、A、C。全部入栈后才开始出栈，故入栈顺序为 C、A、B。",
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
        "hints": ["出栈操作仅删除栈顶元素。", "8 和 7 依次出栈。"],
        "explanation": "8 和 7 出栈后，栈底至栈顶依次为 5、6，故当前栈顶元素为 6。",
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
        "hints": ["共享栈满时，两栈顶相邻。", "左栈顶位于下标 8 的前一个位置。"],
        "explanation": "左栈顶下标加一等于 8，故左栈顶下标为 7。",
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
        "hints": ["两个栈共享数组中的空位。", "左栈释放三个位置，右栈占用其中一个。"],
        "explanation": "左栈释放 3 个位置，右栈占用 1 个位置，故两栈之间剩余 2 个空位。",
        "citation": citation(4, 1),
    },
]

TAIL_VARIANTS = {
    ("queue-length-rear", "循环队列长度"): (
        "长度为 10 的循环队列留一格。队头 front = 8，队内有 4 个元素，队尾元素 rear 在哪一格？",
        "1",
        ["从队头开始计数，将队头元素计为第一项。", "下标 8、9、0 对应前三项，尚有一项未计入。"],
        "队头和队尾均计入队长，故 rear = (8 + 4 − 1) mod 10 = 1。",
    ),
    ("queue-length-front", "循环队列长度"): (
        "循环队列数组长 12，留一格，队尾元素 rear = 3，现有 5 项。队头 front 在哪一格？",
        "11",
        ["从队尾逆向计数，将队尾元素计为第一项。", "下标 3 至 0 共四项，尚需回退一个位置。"],
        "首尾均计入队长。由队尾回退四个位置，得 front = (3 − 4 + 12) mod 12 = 11。",
    ),
    ("queue-length-after-pop", "循环队列长度"): (
        "数组长 9，留一格。队头 front = 7，队尾元素 rear = 3。出队两次后还剩几项？",
        "4",
        ["出队仅更新队头指针。计算队长时须计入首尾元素。", "两次出队后，队头下标由 7 回绕至 0。"],
        "下标 0 至 3 均有效。计入队尾元素后，队长为 4。",
    ),
    ("queue-full-rear", "循环队列判满"): (
        "长为 8 的循环队列留一格，队头 front = 0。队满时队尾元素 rear 在哪一格？",
        "6",
        ["由队头下标确定保留空位。", "队头的前驱下标 7 须留空，队尾元素位于该空位之前。"],
        "下标 7 为保留空位，故队尾元素位于其前驱下标 6。",
    ),
    ("queue-full-push", "循环队列判满"): (
        "长度 9 的循环队列留一格，队头在 3，队尾元素在 0。再入队几项后恰好满？",
        "1",
        ["入队时先将队尾指针移至后继位置，再写入元素。", "队头的前驱下标 2 为保留空位。"],
        "下标 0 已占用，下标 2 须留空，故仅下标 1 可写入。",
    ),
    ("queue-full-capacity", "循环队列判满"): (
        "rear 指向队尾元素，循环队列必须能容纳 12 项，且留一个空位区分队空和队满。数组最短几格？",
        "13",
        ["区分数组长度与有效容量。", "队满时仍须在队尾之后保留一个空位。"],
        "数组须容纳 12 个元素并保留 1 个空位，最小长度为 13。",
    ),
    ("queue-empty-pop", "循环队列判空"): (
        "长为 6 的循环队列留一格，队头在 4，队尾元素在 1。连续出队几次后首次为空？",
        "4",
        ["确定队尾元素的后继位置。", "队头初始下标为 4，队空时应指向下标 2。"],
        "有效下标为 4、5、0、1。四次出队后，队头指向队尾的后继下标 2，队列为空。",
    ),
    ("queue-empty-wrap", "循环队列判空"): (
        "数组长度 7，留一格。rear 指向队尾元素，出队只移动 front。最后一项在 6，出队后 rear 在哪一格？",
        "6",
        ["区分出队对队头指针和队尾指针的影响。", "队头下标由 6 回绕至 0。根据出队规则判断队尾指针是否改变。"],
        "出队时仅更新 front，rear 仍指向下标 6。此时 (rear + 1) mod 7 = front，队列为空。",
    ),
    ("queue-empty-pair", "循环队列判空"): (
        "长度 3 的循环队列留一格，front 指向队头，rear 指向队尾元素。哪一组 (front, rear) 可能是空队？",
        "(0, 2)",
        ["比较队尾下标的后继与队头下标。", "合法下标为 0、1、2。下标 2 的后继回绕至 0。"],
        "仅 (0, 2) 同时满足 (rear + 1) mod 3 = front 和下标范围要求。",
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
    "下标 6、7、0、1 对应从队头到队尾的有效位置。非空时，指针的循环距离加 1 即为元素数，故队长为 4。",
    "设 front = 6，rear = 4。下标 5 为保留空位。由 (4 + 2) mod 8 = 6 可知，该空位的后继为队头，故队满。",
]
