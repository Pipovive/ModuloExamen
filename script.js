// script.js (versión corregida: drops usan item_text, ver-respuestas abre revisión sin cerrar modal)
let timeLeft = 300; // tiempo total del examen en segundos (ajusta)
let timerInterval;
let score = 0;
let totalQuestions = 0;
let questions = [];
let currentQuestion = 0;
let userAnswers = []; // guarda { answer, correct, questionText, type }
let examFinished = false;
let reviewMode = false;

console.log("Script cargado ✅");

// --------------------------------------------------
// CARGA DE PREGUNTAS
// --------------------------------------------------
async function loadQuestions() {
  console.log("Cargando preguntas...");
  try {
    const res = await fetch("getQuestions2.php");
    if (!res.ok) throw new Error("Error fetch: " + res.status);
    questions = await res.json();
    console.log("Preguntas recibidas:", questions);
    totalQuestions = questions.length || 0;
    if (totalQuestions === 0) {
      document.querySelector(".modal-body").innerHTML =
        '<p style="color:darkred">No hay preguntas disponibles.</p>';
      return;
    }
    startTimer();
    loadQuestion();
  } catch (err) {
    console.error(err);
    document.querySelector(".modal-body").innerHTML =
      `<p style="color:red">Error cargando preguntas: ${err.message}</p>`;
  }
}

// --------------------------------------------------
// ACTUALIZAR BARRA Y CONTADOR
// --------------------------------------------------
function updateProgress() {
  const progress = document.getElementById("progress");
  const counter = document.getElementById("question-counter");
  if (!progress || !counter) return;

  const displayIndex = Math.min(currentQuestion + 1, totalQuestions);
  const percent = Number.isFinite((displayIndex / totalQuestions) * 100)
    ? ((displayIndex / totalQuestions) * 100)
    : 0;

  progress.style.width = percent + "%";

  if (reviewMode) {
    counter.textContent = `Revisión ${displayIndex} de ${totalQuestions}`;
  } else if (examFinished) {
    counter.textContent = `Resultado`;
  } else {
    counter.textContent = `Pregunta ${displayIndex} de ${totalQuestions}`;
  }
}

// --------------------------------------------------
// RENDERIZAR PREGUNTA (ahora restaura draggables usando item_text)
// --------------------------------------------------
function loadQuestion() {
  console.log("loadQuestion:", currentQuestion, "reviewMode:", reviewMode, "examFinished:", examFinished);
  const q = questions[currentQuestion];
  if (!q) return console.error("Pregunta no encontrada:", currentQuestion);

  // asegurar modal visible en caso de que estuviera oculto
  const overlay = document.querySelector(".modal-overlay");
  if (overlay) overlay.style.display = "flex";

  document.getElementById("question-text").textContent = q.text;
  const optionsContainer = document.getElementById("options-container");
  optionsContainer.innerHTML = "";

  // botones
  const checkBtn = document.getElementById("check-btn");
  const nextBtn = document.getElementById("next-btn");
  if (checkBtn) checkBtn.style.display = reviewMode || examFinished ? "none" : "inline-block";
  if (nextBtn) nextBtn.style.display = "none";

  // MULTIPLE / TRUEFALSE
  if (q.type === "multiple" || q.type === "truefalse") {
    q.options.forEach((opt) => {
      const label = document.createElement("label");
      label.className = "option-label";
      label.dataset.optId = opt.id;
      if (opt.is_correct == 1 || opt.is_correct === "1") label.dataset.isCorrect = "1";

      const input = document.createElement("input");
      input.type = "radio";
      input.name = "q";
      input.value = opt.id;

      if (userAnswers[currentQuestion] && userAnswers[currentQuestion].answer == opt.id) {
        input.checked = true;
      }

      if (reviewMode || examFinished) {
        input.disabled = true;
        if (label.dataset.isCorrect) label.classList.add("correct");
        if (userAnswers[currentQuestion] && userAnswers[currentQuestion].answer == opt.id && !label.dataset.isCorrect) {
          label.classList.add("incorrect");
        }
      }

      label.appendChild(input);
      const text = opt.text ?? opt.option_text ?? opt.optionText ?? "Opción";
      label.appendChild(document.createTextNode(" " + text));
      optionsContainer.appendChild(label);
    });
  }

  // DRAG & DROP
  else if (q.type === "dragdrop") {
    // statement blanks
    const statement = document.createElement("div");
    statement.style.marginBottom = "12px";

    q.items.forEach((item, i) => {
      const blank = document.createElement("span");
      blank.classList.add("blank");
      blank.id = `blank-${i}`;
      blank.textContent = "___";
      blank.dataset.itemId = ""; // id del item asignado
      blank.addEventListener("dragover", allowDrop);
      blank.addEventListener("drop", drop);
      // click para vaciar (solo si no estamos en review)
      blank.addEventListener("click", () => {
        if (reviewMode || examFinished) return;
        blank.textContent = "___";
        blank.dataset.itemId = "";
        const dragBack = document.getElementById(`drag-${blank.dataset.itemId}`);
        if (dragBack) dragBack.style.visibility = "visible";
      });
      statement.appendChild(blank);
      statement.append(" ");
    });
    optionsContainer.appendChild(statement);

    // draggables (usar copia shuffled)
    const shuffled = q.items.slice().sort(() => Math.random() - 0.5);
    const optionsDiv = document.createElement("div");
    shuffled.forEach((item) => {
      const drag = document.createElement("div");
      drag.classList.add("draggable");
      drag.id = `drag-${item.id}`;
      // **usar item_text si existe** (corrección)
      const itemText = item.item_text ?? item.text ?? item.label ?? "Item";
      drag.textContent = itemText;
      drag.draggable = !(reviewMode || examFinished); // bloquear en revisión
      drag.dataset.itemId = item.id;
      drag.addEventListener("dragstart", dragStart);
      drag.addEventListener("dragend", dragEnd);
      optionsDiv.appendChild(drag);
    });
    optionsContainer.appendChild(optionsDiv);

    // Restaurar respuesta previa (si existe) y esconder draggables usados
    if (userAnswers[currentQuestion] && Array.isArray(userAnswers[currentQuestion].answer)) {
      const savedIds = userAnswers[currentQuestion].answer; // array de ids
      savedIds.forEach((id, idx) => {
        const blank = document.getElementById(`blank-${idx}`);
        const item = q.items.find((it) => String(it.id) === String(id));
        if (item && blank) {
          const text = item.item_text ?? item.text ?? "Item";
          blank.textContent = text;
          blank.dataset.itemId = id;
          const dragEl = document.getElementById(`drag-${id}`);
          if (dragEl) dragEl.style.visibility = "hidden";
        }
      });
    }

    // Si estamos en revisión, colorear blanks correct/incorrect
    if (reviewMode || examFinished) {
      // obtener orden correcto
      const correctOrderIds = q.items
        .slice()
        .sort((a, b) => (a.correct_order || 0) - (b.correct_order || 0))
        .map((it) => String(it.id));
      // ids del usuario
      const userOrderIds = (userAnswers[currentQuestion] && Array.isArray(userAnswers[currentQuestion].answer))
        ? userAnswers[currentQuestion].answer.map(String)
        : [];
      // pintar cada blank según coincida con el id correcto
      userOrderIds.forEach((uid, idx) => {
        const blank = document.getElementById(`blank-${idx}`);
        if (!blank) return;
        if (uid === correctOrderIds[idx]) {
          blank.classList.add("correct");
        } else {
          blank.classList.add("incorrect");
        }
      });
      // deshabilitar draggables visualmente
      optionsDiv.querySelectorAll(".draggable").forEach((d) => {
        d.draggable = false;
        d.style.cursor = "default";
      });
    }
  }

  // feedback previo
  const feedbackEl = document.getElementById("feedback");
  if (userAnswers[currentQuestion]) {
    feedbackEl.textContent = userAnswers[currentQuestion].correct ? "✅ Correcto!" : "❌ Incorrecto!";
    feedbackEl.className = userAnswers[currentQuestion].correct ? "correct" : "incorrect";
  } else {
    feedbackEl.textContent = "";
    feedbackEl.className = "";
  }

  updateProgress();
}

// --------------------------------------------------
// VALIDACIÓN
// --------------------------------------------------
function checkAnswer() {
  const q = questions[currentQuestion];
  const feedback = document.getElementById("feedback");
  let correct = false;
  let chosenAnswer = null;

  if (q.type === "multiple" || q.type === "truefalse") {
    const selector = document.querySelector('input[name="q"]:checked');
    if (!selector) return feedback.textContent = "⚠️ Selecciona una opción.";
    chosenAnswer = selector.value;
    const chosen = q.options.find((opt) => String(opt.id) === String(chosenAnswer));
    correct = chosen && (Number(chosen.is_correct) === 1 || chosen.is_correct === "1");
    feedback.textContent = correct ? "✅ Correcto!" : "❌ Incorrecto!";
  } else if (q.type === "dragdrop") {
    let userOrderIds = [];
    q.items.forEach((item, i) => {
      const blank = document.getElementById(`blank-${i}`);
      userOrderIds.push(blank ? blank.dataset.itemId || "" : "");
    });

    const correctOrderIds = q.items
      .slice()
      .sort((a, b) => (a.correct_order || 0) - (b.correct_order || 0))
      .map((it) => String(it.id));

    const filled = userOrderIds.every((v) => v !== "" && v !== null);
    if (!filled) {
      feedback.textContent = "⚠️ Completa todos los espacios arrastrando los elementos.";
      return;
    }

    correct = JSON.stringify(userOrderIds) === JSON.stringify(correctOrderIds);
    chosenAnswer = userOrderIds.slice();
    feedback.textContent = correct ? "✅ Correcto!" : "❌ Incorrecto!";
  }

  if (typeof userAnswers[currentQuestion] === "undefined") {
    if (correct) score++;
  } else {
    // si ya respondió y cambió de correct a incorrect o viceversa, no ajustar score aquí para evitar duplicados
  }

  userAnswers[currentQuestion] = {
    answer: chosenAnswer,
    correct: !!correct,
    questionText: q.text,
    type: q.type,
  };

  document.getElementById("check-btn").style.display = "none";
  document.getElementById("next-btn").style.display = "inline-block";
  document.getElementById("feedback").className = correct ? "correct" : "incorrect";
}

// --------------------------------------------------
// NAVEGACIÓN
// --------------------------------------------------
function nextQuestion() {
  if (currentQuestion < totalQuestions - 1) {
    currentQuestion++;
    loadQuestion();
  } else {
    finishExam();
  }
}
function previousQuestion() {
  if (currentQuestion > 0) {
    currentQuestion--;
    loadQuestion();
  }
}

// --------------------------------------------------
// FINAL DEL EXAMEN
// --------------------------------------------------
function finishExam() {
  examFinished = true;
  clearInterval(timerInterval);
  const percent = (score / totalQuestions) * 100;
  const passed = percent >= 70;

  const container = document.querySelector(".modal-body");
  container.innerHTML = `
    <div class="result-card ${passed ? "passed" : "failed"}" style="display:flex;gap:20px;align-items:center;">
      <div style="flex:1;min-width:120px;">
        <div style="width:100%;height:160px;border-radius:12px;display:flex;align-items:center;justify-content:center;">
          <img src="${passed ? 'bien1.png' : 'error1.png'}"
              alt="${passed ? 'Aprobado' : 'No aprobado'}"
              style="max-width:100%;max-height:100%;object-fit:contain;border-radius:12px;">
        </div>
      </div>
      <div style="flex:2;">
        <h3 style="margin:0">Módulo</h3>
        <h2 style="margin:6px 0">HTML</h2>
        <p style="margin:6px 0"><b>TIEMPO</b> ${formatTimeElapsed()}</p>
        <h3 style="margin-top:12px">${passed ? "¡Excelente trabajo!" : "No alcanzaste el puntaje mínimo"}</h3>
        <p>${passed ? `Has respondido correctamente ${score} de ${totalQuestions} preguntas.`
                     : `Has respondido correctamente ${score} de ${totalQuestions}. Puedes repasar tus errores usando "Ver mis respuestas".`}</p>

        <div style="margin-top:14px;display:flex;gap:10px;">
          <button class="btn" id="ver-respuestas-btn">Ver mis respuestas</button>
          <button class="btn" onclick="closeModal()">Cerrar</button>
        </div>
      </div>
    </div>
  `;

  // Listener del botón "Ver mis respuestas"
  setTimeout(() => {
    const verBtn = document.getElementById("ver-respuestas-btn");
    if (verBtn) {
      verBtn.addEventListener("click", showReviewMode);
    }
  }, 50);
}

// --------------------------------------------------
// MODO REVISIÓN (YA NO CIERRA EL MODAL)
// --------------------------------------------------
function showReviewMode() {
  // NO ejecutar closeModal() — queremos mantener el modal abierto y volver a mostrar las preguntas
  reviewMode = true;
  examFinished = false;
  currentQuestion = 0;

  // Ocultar/Desactivar botón "Anterior" buscándolo por su onclick (porque en tu HTML no tiene id)
  const prevBtnByOnclick = document.querySelector('button[onclick="previousQuestion()"]');
  if (prevBtnByOnclick) {
    prevBtnByOnclick.style.display = "none";
  }
  // También ocultar el botón "Comprobar" por seguridad (loadQuestion lo hará)
  const checkBtn = document.getElementById("check-btn");
  if (checkBtn) checkBtn.style.display = "none";

  // Preparar botón Siguiente para navegar en revisión
  const nextBtn = document.getElementById("next-btn");
  if (nextBtn) {
    nextBtn.style.display = "inline-block";
    nextBtn.textContent = "Siguiente respuesta";
    nextBtn.onclick = () => {
      if (currentQuestion < questions.length - 1) {
        currentQuestion++;
        loadQuestion();
      } else {
        // al terminar la revisión, volver al panel de resultado
        finishExam();
      }
    };
  }

  // Finalmente, cargar la primera pregunta en modo revisión
  loadQuestion();
}

// --------------------------------------------------
function formatTimeElapsed() {
  const total = Math.max(0, (300 - timeLeft));
  const min = Math.floor(total / 60).toString().padStart(2, "0");
  const sec = (total % 60).toString().padStart(2, "0");
  return `${min}:${sec}`;
}

function startTimer() {
  const timerElement = document.getElementById("timer");
  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    let minutes = Math.floor(timeLeft / 60);
    let seconds = timeLeft % 60;
    if (timerElement) timerElement.textContent = `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      finishExam();
    }
    timeLeft--;
  }, 1000);
}

// --------------------------------------------------
// DRAG & DROP
// --------------------------------------------------
function allowDrop(ev) { ev.preventDefault(); }
function dragStart(ev) {
  ev.dataTransfer.setData("text/plain", ev.target.id);
  ev.target.classList.add("dragging");
}
function dragEnd(ev) {
  ev.target.classList.remove("dragging");
}
function drop(ev) {
  ev.preventDefault();
  const id = ev.dataTransfer.getData("text/plain");
  const draggedElement = document.getElementById(id);
  const blank = ev.currentTarget;
  if (!blank || !draggedElement) return;
  blank.textContent = draggedElement.textContent;
  blank.dataset.itemId = draggedElement.dataset.itemId || draggedElement.id.replace("drag-", "");
  draggedElement.style.visibility = "hidden";
  blank.classList.remove("drag-over");
}

// --------------------------------------------------
function closeModal() {
  document.querySelector(".modal-overlay").style.display = "none";
  clearInterval(timerInterval);
}

window.addEventListener("error", (e) => {
  console.error("Error capturado:", e.message, e);
});

// --------------------------------------------------
loadQuestions();
