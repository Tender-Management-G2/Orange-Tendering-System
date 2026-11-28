(function () {
    "use strict";

    if (window.OrangeReportSignatures) {
        window.OrangeReportSignatures.init();
        return;
    }

    function init() {
        document.querySelectorAll("[data-report-signature]").forEach(setupPad);
    }

    function setupPad(pad) {
        if (pad.dataset.signatureReady) {
            return;
        }

        pad.dataset.signatureReady = "true";

        const canvas = pad.querySelector("canvas");
        const context = canvas.getContext("2d");
        const form = pad.closest("form");
        const signatureInput = pad.querySelector('input[name="signatureImage"]');
        const errorMessage = pad.querySelector("[data-signature-error]");
        const clearButton = pad.querySelector("[data-signature-clear]");

        let isDrawing = false;
        let hasSignature = false;
        let lastPoint;

        context.lineWidth = 3;
        context.lineCap = "round";
        context.strokeStyle = "#111";

        canvas.addEventListener("pointerdown", (event) => {
            isDrawing = true;
            lastPoint = getPoint(canvas, event);
            canvas.setPointerCapture(event.pointerId);

            // ارسم نقطة صغيرة عند بداية التوقيع.
            drawLine(lastPoint, {
                x: lastPoint.x + 0.1,
                y: lastPoint.y + 0.1
            });

            hasSignature = true;
            errorMessage.hidden = true;
            event.preventDefault();
        });

        canvas.addEventListener("pointermove", (event) => {
            if (!isDrawing) {
                return;
            }

            const nextPoint = getPoint(canvas, event);
            drawLine(lastPoint, nextPoint);
            lastPoint = nextPoint;
        });

        function stopDrawing() {
            isDrawing = false;
        }

        canvas.addEventListener("pointerup", stopDrawing);
        canvas.addEventListener("pointercancel", stopDrawing);
        canvas.addEventListener("lostpointercapture", stopDrawing);

        clearButton.addEventListener("click", () => {
            context.clearRect(0, 0, canvas.width, canvas.height);
            hasSignature = false;
            signatureInput.value = "";
        });

        // جهّز الصورة قبل ما كود النموذج يقرأ الحقول.
        form.addEventListener("submit", (event) => {
            if (needsSignature(form, event.submitter) && !hasSignature) {
                event.preventDefault();
                event.stopImmediatePropagation();
                errorMessage.hidden = false;
                canvas.scrollIntoView({ block: "center" });
                return;
            }

            signatureInput.value = hasSignature
                ? canvas.toDataURL("image/png")
                : "";
        }, true);

        function drawLine(from, to) {
            context.beginPath();
            context.moveTo(from.x, from.y);
            context.lineTo(to.x, to.y);
            context.stroke();
        }
    }

    function getPoint(canvas, event) {
        const bounds = canvas.getBoundingClientRect();

        return {
            x: (event.clientX - bounds.left) * canvas.width / bounds.width,
            y: (event.clientY - bounds.top) * canvas.height / bounds.height
        };
    }

    function needsSignature(form, button) {
        const isDraft = button?.name === "intent" && button.value === "save";

        if (isDraft) {
            return false;
        }

        const decision = form.querySelector('select[name="decision"]');
        const isTopCommittee = form.action.includes("/TopCommittee/");

        return !decision || decision.value === "Approve" || isTopCommittee;
    }

    window.OrangeReportSignatures = { init };
    init();

    // شغّل مربع التوقيع لما ينضاف داخل نافذة تُفتح لاحقًا.
    new MutationObserver(init).observe(document.body, {
        childList: true,
        subtree: true
    });
}());