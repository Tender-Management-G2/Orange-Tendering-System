(function () {
"use strict";

const chat = document.querySelector("[data-ai-chat]");

if (chat) {
    const button = chat.querySelector(".ai-fab");
    const panel = chat.querySelector(".ai-panel");
    const closeButton = chat.querySelector("[data-ai-close]");
    const form = chat.querySelector(".ai-form");
    const input = form.querySelector("textarea");
    const sendButton = form.querySelector(".ai-send");
    const messages = chat.querySelector(".ai-messages");

    let conversationId = null;
    let welcomed = false;

    function showChat(isOpen) {
        panel.hidden = !isOpen;
        button.setAttribute("aria-expanded", String(isOpen));
        chat.classList.toggle("is-open", isOpen);

        if (isOpen) {
            input.focus();
            showWelcome();
        }
    }

    // The first time the chat opens: greet the user by name and offer
    // suggestions for their role (from /AiChat/Welcome).
    async function showWelcome() {
        if (welcomed) {
            return;
        }
        welcomed = true;

        try {
            const url = chat.dataset.welcomeUrl || "/AiChat/Welcome";
            const response = await fetch(url + "?page=" + encodeURIComponent(chat.dataset.page));
            if (!response.ok) {
                return;
            }

            const { welcome } = await response.json();
            const line = showMessage("Orange AI", welcome.message);

            (welcome.suggestions || []).forEach(suggestion => {
                const choice = document.createElement("button");
                choice.type = "button";
                choice.className = "ai-chip";
                choice.textContent = suggestion;
                choice.addEventListener("click", () => send(suggestion));
                line.appendChild(document.createElement("br"));
                line.appendChild(choice);
            });
            messages.prepend(line);
        } catch {
            // The chat still works without the welcome.
        }
    }

    const internalLink = /^\/[A-Za-z0-9][A-Za-z0-9/_-]*$/;

    // Text only (never innerHTML): **bold** becomes <strong>, a line holding a
    // site path such as /Workflow/Details/5 becomes a link.
    function addText(line, text) {
        String(text).split(/(\*\*[^*]+\*\*)/).forEach(part => {
            if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
                const strong = document.createElement("strong");
                strong.textContent = part.slice(2, -2);
                line.appendChild(strong);
            } else if (internalLink.test(part.trim())) {
                const link = document.createElement("a");
                link.href = part.trim();
                link.textContent = part.trim();
                line.appendChild(link);
            } else {
                line.appendChild(document.createTextNode(part));
            }
        });
    }

    function showMessage(sender, text, extras = {}) {
        const line = document.createElement("p");
        line.style.whiteSpace = "pre-line";
        addText(line, `${sender}: ${text}`);

        // Report files the server saved: show a download link.
        const file = extras.file;
        if (file && typeof file.downloadUrl === "string" && file.downloadUrl.startsWith("/AiChat/Download/")) {
            const link = document.createElement("a");
            link.href = file.downloadUrl;
            link.setAttribute("download", file.fileName || "");
            link.textContent = `⬇ تنزيل / Download ${file.fileName || ""}`;
            line.appendChild(document.createElement("br"));
            line.appendChild(link);
        }

        // Actions that need the user's confirmation (approve, sign, ...).
        if (extras.pendingAction) {
            const bar = document.createElement("div");
            [["تأكيد / Confirm", "confirm"], ["إلغاء / Cancel", "cancel"]].forEach(([label, answer]) => {
                const choice = document.createElement("button");
                choice.type = "button";
                choice.textContent = label;
                choice.addEventListener("click", () => {
                    bar.remove();
                    send(answer, extras.pendingAction);
                });
                bar.appendChild(choice);
            });
            line.appendChild(bar);
        }

        messages.appendChild(line);
        messages.scrollTop = messages.scrollHeight;
        return line;
    }

    function readPayload(payload) {
        if (!payload) {
            return {};
        }

        try {
            const data = JSON.parse(payload);
            return {
                file: data.file,
                pendingAction: data.state === "Confirming" ? data.actionId : null
            };
        } catch {
            return {};
        }
    }

    window.OrangeAI = Object.freeze({ open: () => showChat(true) });

    button.addEventListener("click", () => {
        showChat(panel.hidden);
    });

    closeButton.addEventListener("click", () => {
        showChat(false);
        button.focus();
    });

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        send(input.value.trim());
    });

    async function send(message, actionId = null) {
        if (!message || sendButton.disabled) {
            return;
        }

        showMessage("أنت", message);
        input.value = "";
        sendButton.disabled = true;

        // The AI model can take a while; show that the request is running.
        const waiting = showMessage("Orange AI", "… جارٍ التفكير / Thinking …");

        try {
            const response = await fetch(chat.dataset.sendUrl, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "RequestVerificationToken": chat.dataset.csrf
                },
                body: JSON.stringify({
                    conversationId,
                    message,
                    page: chat.dataset.page,
                    actionId
                })
            });

            const reply = await response.json();

            if (Number.isInteger(reply.conversationId)) {
                conversationId = reply.conversationId;
            }

            if (!response.ok) {
                throw new Error(reply.error || "تعذّر إرسال الرسالة.");
            }

            showMessage("Orange AI", reply.reply, readPayload(reply.payload));

            // "Take me to ..." answers carry a site path to open.
            const url = reply.navigate;
            if (typeof url === "string" && internalLink.test(url.split(/[?#]/)[0])) {
                setTimeout(() => location.assign(url), 1200);
            }
        } catch (error) {
            showMessage("خطأ", error.message);
            input.value = message;
        } finally {
            waiting.remove();
            sendButton.disabled = false;
            input.focus();
        }
    }
}
})();
