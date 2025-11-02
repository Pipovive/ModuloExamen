<?php
$conn = new mysqli('localhost:3307','root','','exam_html');

if ($conn->connect_error) {
    die("Error de conexión: " . $conn->connect_error);
}

$sql = "SELECT q.id, q.text, q.type, o.id AS option_id, o.option_text, o.is_correct,
               d.id AS drag_id, d.item_text, d.correct_order
        FROM questions q
        LEFT JOIN options o ON q.id = o.question_id
        LEFT JOIN drag_items d ON q.id = d.question_id
        ORDER BY q.id, o.id, d.correct_order";

$result = $conn->query($sql);

$questions = [];

while ($row = $result->fetch_assoc()) {
    $qid = $row['id'];

    if (!isset($questions[$qid])) {
        $questions[$qid] = [
            'id' => $qid,
            'text' => $row['text'],
            'type' => $row['type'],
            'options' => [],
            'items' => []
        ];
    }

    if ($row['option_id']) {
        $questions[$qid]['options'][] = [
            'id' => $row['option_id'],
            'text' => $row['option_text'],
            'is_correct' => $row['is_correct']
        ];
    }

    if ($row['drag_id']) {
        $questions[$qid]['items'][] = [
            'id' => $row['drag_id'],
            'item_text' => $row['item_text'],
            'correct_order' => (int)$row['correct_order']
        ];
    }
}

header('Content-Type: application/json');
echo json_encode(array_values($questions));
