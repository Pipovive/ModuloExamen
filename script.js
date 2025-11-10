// script.js (versión corregida: eventos mejorados y debugging)
let timeLeft = 300;
let timerInterval;
let score = 0;
let totalQuestions = 0;
let questions = [];
let currentQuestion = 0;
let userAnswers = [];
let examFinished = false;
let reviewMode = false;

console.log("✅ Script cargado correctamente");

// --------------------------------------------------
// CARGA DE PREGUNTAS
// --------------------------------------------------
async function loadQuestions() {
  console.log("📥 Cargando preguntas...");
  try {
    const res = await fetch("getQuestions2.php");
    if (!res.ok) throw new Error("Error fetch: " + res.status);
    questions = await res.json();
    console.log("✅ Preguntas recibidas:", questions);
    totalQuestions = questions.length || 0;
    
    if (totalQuestions === 0) {
      document.querySelector(".modal-body").innerHTML =
        '<p style="color:darkred">⚠️ No hay preguntas disponibles.</p>';
      return;
    }
    
    startTimer();
    loadQuestion();
  } catch (err) {
    console.error("❌ Error cargando preguntas:", err);
    document.querySelector(".modal-body").innerHTML =
      `<p style="color:red">❌ Error cargando preguntas: ${err.message}</p>`;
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
// ACTUALIZAR BOTONES DE NAVEGACIÓN
// --------------------------------------------------
function updateNavigationButtons() {
  const prevBtn = document.querySelector('button[onclick="previousQuestion()"]');
  const nextBtn = document.getElementById("next-btn");
  const checkBtn = document.getElementById("check-btn");
  const summaryBtn = document.getElementById("summary-btn");

  console.log("🔄 Actualizando botones - reviewMode:", reviewMode, "examFinished:", examFinished);

  if (reviewMode) {
    // En modo revisión: mostrar ambos botones de navegación
    if (prevBtn) {
      prevBtn.style.display = currentQuestion > 0 ? "inline-block" : "none";
      prevBtn.textContent = "Anterior";
    }
    
    if (nextBtn) {
      nextBtn.style.display = "inline-block";
      if (currentQuestion < totalQuestions - 1) {
        nextBtn.textContent = "Siguiente";
      } else {
        nextBtn.textContent = "Volver al resumen";
      }
    }
    
    if (checkBtn) checkBtn.style.display = "none";
    if (summaryBtn) summaryBtn.style.display = "none";
    
  } else if (examFinished) {
    // Pantalla de resultados
    if (prevBtn) prevBtn.style.display = "none";
    if (nextBtn) nextBtn.style.display = "none";
    if (checkBtn) checkBtn.style.display = "none";
    if (summaryBtn) summaryBtn.style.display = "none";
    
  } else {
    // Modo examen normal
    if (prevBtn) {
      prevBtn.style.display = currentQuestion > 0 ? "inline-block" : "none";
      prevBtn.textContent = "Anterior";
    }
    
    const alreadyAnswered = userAnswers[currentQuestion] !== undefined;
    
    if (checkBtn) {
      checkBtn.style.display = alreadyAnswered ? "none" : "inline-block";
    }
    
    if (nextBtn) {
      nextBtn.style.display = alreadyAnswered ? "inline-block" : "none";
      nextBtn.textContent = currentQuestion < totalQuestions - 1 ? "Siguiente" : "Finalizar";
    }
    
    if (summaryBtn) summaryBtn.style.display = "none";
  }
}

// --------------------------------------------------
// RENDERIZAR PREGUNTA
// --------------------------------------------------
function loadQuestion() {
  console.log("📝 Cargando pregunta:", currentQuestion, "reviewMode:", reviewMode);
  const q = questions[currentQuestion];
  if (!q) {
    console.error("❌ Pregunta no encontrada:", currentQuestion);
    return;
  }

  const overlay = document.querySelector(".modal-overlay");
  if (overlay) overlay.style.display = "flex";

  document.getElementById("question-text").textContent = q.text;
  const optionsContainer = document.getElementById("options-container");
  optionsContainer.innerHTML = "";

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
        if (label.dataset.isCorrect) {
          label.style.backgroundColor = "#d4edda";
          label.style.borderColor = "#28a745";
        }
        if (userAnswers[currentQuestion] && userAnswers[currentQuestion].answer == opt.id && !label.dataset.isCorrect) {
          label.style.backgroundColor = "#f8d7da";
          label.style.borderColor = "#dc3545";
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
    const statement = document.createElement("div");
    statement.style.marginBottom = "12px";

    q.items.forEach((item, i) => {
      const blank = document.createElement("span");
      blank.classList.add("blank");
      blank.id = `blank-${i}`;
      blank.textContent = "___";
      blank.dataset.itemId = "";
      blank.addEventListener("dragover", allowDrop);
      blank.addEventListener("drop", drop);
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

    const shuffled = q.items.slice().sort(() => Math.random() - 0.5);
    const optionsDiv = document.createElement("div");
    shuffled.forEach((item) => {
      const drag = document.createElement("div");
      drag.classList.add("draggable");
      drag.id = `drag-${item.id}`;
      const itemText = item.item_text ?? item.text ?? item.label ?? "Item";
      drag.textContent = itemText;
      drag.draggable = !(reviewMode || examFinished);
      drag.dataset.itemId = item.id;
      drag.addEventListener("dragstart", dragStart);
      drag.addEventListener("dragend", dragEnd);
      optionsDiv.appendChild(drag);
    });
    optionsContainer.appendChild(optionsDiv);

    if (userAnswers[currentQuestion] && Array.isArray(userAnswers[currentQuestion].answer)) {
      const savedIds = userAnswers[currentQuestion].answer;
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

    if (reviewMode || examFinished) {
      const correctOrderIds = q.items
        .slice()
        .sort((a, b) => (a.correct_order || 0) - (b.correct_order || 0))
        .map((it) => String(it.id));
      const userOrderIds = (userAnswers[currentQuestion] && Array.isArray(userAnswers[currentQuestion].answer))
        ? userAnswers[currentQuestion].answer.map(String)
        : [];
      
      userOrderIds.forEach((uid, idx) => {
        const blank = document.getElementById(`blank-${idx}`);
        if (!blank) return;
        if (uid === correctOrderIds[idx]) {
          blank.style.backgroundColor = "#d4edda";
          blank.style.borderColor = "#28a745";
        } else {
          blank.style.backgroundColor = "#f8d7da";
          blank.style.borderColor = "#dc3545";
        }
      });
      
      optionsDiv.querySelectorAll(".draggable").forEach((d) => {
        d.draggable = false;
        d.style.cursor = "default";
        d.style.opacity = "0.6";
      });
    }
  }

  const feedbackEl = document.getElementById("feedback");
  if (userAnswers[currentQuestion]) {
    const isCorrect = userAnswers[currentQuestion].correct;
    feedbackEl.textContent = isCorrect ? "✅ Correcto!" : "❌ Incorrecto!";
    feedbackEl.style.color = isCorrect ? "#28a745" : "#dc3545";
    feedbackEl.style.fontWeight = "bold";
    feedbackEl.style.fontSize = "16px";
    feedbackEl.style.marginTop = "15px";
  } else {
    feedbackEl.textContent = "";
  }

  updateProgress();
  updateNavigationButtons();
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
    if (!selector) {
      feedback.textContent = "⚠️ Selecciona una opción.";
      feedback.style.color = "#ff9800";
      return;
    }
    chosenAnswer = selector.value;
    const chosen = q.options.find((opt) => String(opt.id) === String(chosenAnswer));
    correct = chosen && (Number(chosen.is_correct) === 1 || chosen.is_correct === "1");
    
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
      feedback.style.color = "#ff9800";
      return;
    }

    correct = JSON.stringify(userOrderIds) === JSON.stringify(correctOrderIds);
    chosenAnswer = userOrderIds.slice();
  }

  if (typeof userAnswers[currentQuestion] === "undefined" && correct) {
    score++;
  }

  userAnswers[currentQuestion] = {
    answer: chosenAnswer,
    correct: !!correct,
    questionText: q.text,
    type: q.type,
  };

  feedback.textContent = correct ? "✅ Correcto!" : "❌ Incorrecto!";
  feedback.style.color = correct ? "#28a745" : "#dc3545";
  feedback.style.fontWeight = "bold";
  feedback.style.fontSize = "16px";

  updateNavigationButtons();
}

// --------------------------------------------------
// NAVEGACIÓN
// --------------------------------------------------
function nextQuestion() {
  if (reviewMode) {
    if (currentQuestion < totalQuestions - 1) {
      currentQuestion++;
      loadQuestion();
    } else {
      finishExam();
    }
  } else {
    if (currentQuestion < totalQuestions - 1) {
      currentQuestion++;
      loadQuestion();
    } else {
      finishExam();
    }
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
  console.log("🏁 Finalizando examen...");
  examFinished = true;
  reviewMode = false;
  clearInterval(timerInterval);
  const percent = (score / totalQuestions) * 100;
  const passed = percent >= 70;

  const container = document.querySelector(".modal-body");
  container.innerHTML = `
    <div class="result-card ${passed ? "passed" : "failed"}" style="display:flex;gap:20px;align-items:center;flex-wrap:wrap;">
      <div style="flex:1;min-width:120px;">
        <div style="width:100%;height:160px;border-radius:12px;display:flex;align-items:center;justify-content:center;">
          <img src="${passed ? 'bien1.png' : 'error1.png'}"
              alt="${passed ? 'Aprobado' : 'No aprobado'}"
              onerror="this.style.display='none'"
              style="max-width:100%;max-height:100%;object-fit:contain;border-radius:12px;">
        </div>
      </div>
      <div style="flex:2;min-width:250px;">
        <h3 style="margin:0">Módulo</h3>
        <h2 style="margin:6px 0">HTML</h2>
        <p style="margin:6px 0"><b>TIEMPO</b> ${formatTimeElapsed()}</p>
        <p style="margin:6px 0"><b>PUNTUACIÓN</b> ${score}/${totalQuestions} (${Math.round(percent)}%)</p>
        <h3 style="margin-top:12px">${passed ? "¡Excelente trabajo!" : "No alcanzaste el puntaje mínimo"}</h3>
        <p>${passed ? `Has respondido correctamente ${score} de ${totalQuestions} preguntas.`
                     : `Has respondido correctamente ${score} de ${totalQuestions}. Puedes repasar tus respuestas.`}</p>

        <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;">
          <button class="btn" id="ver-respuestas-btn" style="background:#007bff;">📋 Ver mis respuestas</button>
          <button class="btn" onclick="closeModal()" style="background:#6c757d;">Cerrar</button>
        </div>
      </div>
    </div>
  `;

  console.log("✅ Pantalla de resultados renderizada");

  // CRÍTICO: Esperar a que el DOM se actualice antes de agregar el listener
  setTimeout(() => {
    const verBtn = document.getElementById("ver-respuestas-btn");
    console.log("🔍 Buscando botón 'Ver mis respuestas':", verBtn);
    
    if (verBtn) {
      console.log("✅ Botón encontrado, agregando listener");
      
      // Remover cualquier listener previo
      verBtn.onclick = null;
      
      // Agregar nuevo listener
      verBtn.addEventListener("click", function(e) {
        e.preventDefault();
        console.log("🖱️ Click en 'Ver mis respuestas' detectado");
        showReviewMode();
      });
      
      console.log("✅ Listener agregado correctamente");
    } else {
      console.error("❌ Botón 'Ver mis respuestas' NO encontrado");
    }
  }, 100);
  
  updateNavigationButtons();
}

// --------------------------------------------------
// MODO REVISIÓN
// --------------------------------------------------
function showReviewMode() {
  console.log("🔍 Iniciando modo revisión...");
  reviewMode = true;
  examFinished = false;
  currentQuestion = 0;
  
  // CRÍTICO: Restaurar la estructura HTML del modal-body
  const container = document.querySelector(".modal-body");
  container.innerHTML = `
    <p class="question" id="question-text"></p>
    <div id="options-container"></div>
    <p id="feedback"></p>
  `;
  
  console.log("✅ Estructura HTML restaurada");
  console.log("✅ Variables actualizadas - reviewMode:", reviewMode, "examFinished:", examFinished);
  
  loadQuestion();
  
  console.log("✅ Modo revisión activado");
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
  console.error("❌ Error global capturado:", e.message, e);
});

// --------------------------------------------------
console.log("🚀 Iniciando carga de preguntas...");
loadQuestions();