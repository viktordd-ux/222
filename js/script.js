document.addEventListener("DOMContentLoaded", function () {
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }
  window.scrollTo(0, 0);
  requestAnimationFrame(function () {
    window.scrollTo(0, 0);
  });

  var DEFAULT_LOCATION = {
    lat: "45.284209",
    lng: "38.113200",
  };
  var DEFAULT_COUNTDOWN_TARGET = "2026-06-06T15:00:00+03:00";
  var connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  var shouldReduceEffects = Boolean(connection && connection.saveData);

  var form = document.querySelector("[data-rsvp-form]");
  var routeButton = document.querySelector(".location__map-btn, .location-card__route");
  var locationCard = document.querySelector(".location-card, .location--fullbleed");
  var countdownContainer = document.querySelector("[data-countdown-target]");

  if (form) {
    var nameInput = form.querySelector('[name="rsvp_name"]');
    var surnameInput = form.querySelector('[name="rsvp_surname"]');
    var attendanceInputs = form.querySelectorAll('[name="rsvp_attendance"]');
    var guestsInput = form.querySelector('[name="rsvp_guest_count"]');
    var companionInput = form.querySelector('[name="rsvp_companion"]');
    var messageInput = form.querySelector('[name="rsvp_message"]');
    var statusNode = form.querySelector("[data-rsvp-status]");
    var submitButton = form.querySelector(".rsvp-form__submit");
    var telegramProxyUrl = (form.dataset.telegramProxyUrl || "").trim();
    var formspreeEndpoint = (form.dataset.formspreeEndpoint || "").trim();

    var getErrorNode = function (fieldName) {
      return form.querySelector('[data-error-for="' + fieldName + '"]');
    };

    var setFieldError = function (fieldName, message) {
      var errorNode = getErrorNode(fieldName);
      var field = form.querySelector('[name="' + fieldName + '"]');

      if (errorNode) {
        errorNode.textContent = message;
      }

      if (field) {
        field.setAttribute("aria-invalid", "true");
      }
    };

    var clearFieldError = function (fieldName) {
      var errorNode = getErrorNode(fieldName);
      var fields = form.querySelectorAll('[name="' + fieldName + '"]');

      if (errorNode) {
        errorNode.textContent = "";
      }

      fields.forEach(function (field) {
        field.removeAttribute("aria-invalid");
      });
    };

    var setStatusMessage = function (message, type) {
      if (!statusNode) {
        return;
      }

      statusNode.classList.remove("rsvp-form__status--success", "rsvp-form__status--error");

      if (type) {
        statusNode.classList.add("rsvp-form__status--" + type);
      }

      statusNode.textContent = message;
    };

    var clearStatusMessage = function () {
      setStatusMessage("", "");
    };

    var clearAllErrors = function () {
      clearFieldError("rsvp_name");
      clearFieldError("rsvp_surname");
      clearFieldError("rsvp_attendance");
      clearFieldError("rsvp_guest_count");
      clearFieldError("rsvp_companion");
      clearFieldError("rsvp_message");
      clearStatusMessage();
    };

    var hasValue = function (value) {
      return typeof value === "string" && value.trim().length > 0;
    };

    var getAttendanceLabel = function (value) {
      if (value === "yes") {
        return "Да";
      }

      if (value === "no") {
        return "Нет";
      }

      return "Не указано";
    };

    var buildRsvpMessage = function (payload) {
      return [
        "Новая RSVP-анкета",
        "",
        "Имя: " + payload.name,
        "Фамилия: " + payload.surname,
        "Статус присутствия: " + getAttendanceLabel(payload.attendance),
        "Имя спутника: " + (payload.companion || "—"),
        "Количество гостей: " + payload.guests,
        "Вопросы/пожелания: " + (payload.message || "Не указано"),
      ].join("\n");
    };

    var isValidHttpsProxyUrl = function (urlString) {
      if (!hasValue(urlString)) {
        return false;
      }
      try {
        var u = new URL(urlString);
        return u.protocol === "https:" && u.hostname.length > 0;
      } catch (e) {
        return false;
      }
    };

    var isValidFormspreeEndpoint = function (urlString) {
      if (!hasValue(urlString)) {
        return false;
      }
      try {
        var u = new URL(urlString);
        var hostOk = u.hostname === "formspree.io" || u.hostname === "www.formspree.io";
        return u.protocol === "https:" && hostOk && /^\/f\/[^/]+\/?$/.test(u.pathname);
      } catch (e) {
        return false;
      }
    };

    var RSVP_FETCH_MS = 28000;

    var sendRsvpViaTelegramProxy = function (payload) {
      var controller = new AbortController();
      var timerId = window.setTimeout(function () {
        controller.abort();
      }, RSVP_FETCH_MS);
      return fetch(telegramProxyUrl, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        keepalive: true,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text: buildRsvpMessage(payload) }),
      })
        .then(function (response) {
          return response.text().then(function (raw) {
            window.clearTimeout(timerId);
            var data;
            try {
              data = raw ? JSON.parse(raw) : {};
            } catch (e) {
              throw new Error("Ответ прокси не JSON.");
            }
            if (!response.ok || !data.ok) {
              throw new Error((data && (data.description || data.error)) || "Ошибка Telegram (" + response.status + ")");
            }
            return data;
          });
        })
        .catch(function (err) {
          window.clearTimeout(timerId);
          if (err && err.name === "AbortError") {
            throw new Error("Таймаут. Проверьте сеть.");
          }
          throw err;
        });
    };

    var sendRsvpViaFormspree = function (payload) {
      var controller = new AbortController();
      var timerId = window.setTimeout(function () {
        controller.abort();
      }, RSVP_FETCH_MS);
      return fetch(formspreeEndpoint, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          _subject: "RSVP свадьба — " + payload.name + " " + payload.surname,
          message: buildRsvpMessage(payload),
        }),
      })
        .then(function (response) {
          return response.text().then(function (raw) {
            window.clearTimeout(timerId);
            var data;
            try {
              data = raw ? JSON.parse(raw) : {};
            } catch (e) {
              if (!response.ok) {
                throw new Error("Ошибка Formspree (" + response.status + ")");
              }
              throw new Error("Ответ Formspree не JSON.");
            }
            if (!response.ok) {
              throw new Error((data && (data.error || data.message)) || "Ошибка отправки (" + response.status + ")");
            }
            return data;
          });
        })
        .catch(function (err) {
          window.clearTimeout(timerId);
          if (err && err.name === "AbortError") {
            throw new Error("Таймаут. Проверьте сеть.");
          }
          throw err;
        });
    };

    var isNetworkLikeFailure = function (err) {
      if (!err) {
        return false;
      }
      if (err.name === "TypeError") {
        return true;
      }
      var msg = String(err.message || "");
      return (
        msg.indexOf("Failed to fetch") !== -1 ||
        msg.indexOf("NetworkError") !== -1 ||
        msg.indexOf("Load failed") !== -1
      );
    };

    var sendRsvpAutomatic = function (payload) {
      var useTelegram = isValidHttpsProxyUrl(telegramProxyUrl);
      var useFormspree = isValidFormspreeEndpoint(formspreeEndpoint);

      if (!useTelegram && !useFormspree) {
        return Promise.reject(
          new Error(
            "Не настроена отправка: укажите в форме либо data-telegram-proxy-url (Worker → Telegram), либо data-formspree-endpoint (письмо на почту через formspree.io)."
          )
        );
      }

      var run = function () {
        if (useTelegram) {
          return sendRsvpViaTelegramProxy(payload);
        }
        return sendRsvpViaFormspree(payload);
      };

      return run().catch(function (firstErr) {
        if (!isNetworkLikeFailure(firstErr)) {
          throw firstErr;
        }
        return new Promise(function (resolve) {
          window.setTimeout(resolve, 500);
        }).then(run);
      });
    };

    var validateForm = function () {
      var errorsCount = 0;
      var firstInvalidField = null;
      var nameValue = nameInput ? nameInput.value.trim() : "";
      var surnameValue = surnameInput ? surnameInput.value.trim() : "";
      var guestsValue = guestsInput ? guestsInput.value.trim() : "";
      var messageValue = messageInput ? messageInput.value.trim() : "";
      var attendanceValue = form.querySelector('[name="rsvp_attendance"]:checked');
      var namePattern = /^[A-Za-zА-Яа-яЁё\s'-]+$/;

      if (!hasValue(nameValue)) {
        setFieldError("rsvp_name", "Укажите ваше имя.");
        firstInvalidField = firstInvalidField || nameInput;
        errorsCount += 1;
      } else if (nameValue.length < 2 || !namePattern.test(nameValue)) {
        setFieldError("rsvp_name", "Имя должно содержать минимум 2 символа без спецзнаков.");
        firstInvalidField = firstInvalidField || nameInput;
        errorsCount += 1;
      }

      if (!hasValue(surnameValue)) {
        setFieldError("rsvp_surname", "Укажите вашу фамилию.");
        firstInvalidField = firstInvalidField || surnameInput;
        errorsCount += 1;
      } else if (surnameValue.length < 2 || !namePattern.test(surnameValue)) {
        setFieldError("rsvp_surname", "Фамилия должна содержать минимум 2 символа без спецзнаков.");
        firstInvalidField = firstInvalidField || surnameInput;
        errorsCount += 1;
      }

      if (!attendanceValue) {
        setFieldError("rsvp_attendance", "Выберите, сможете ли присутствовать.");
        firstInvalidField = firstInvalidField || attendanceInputs[0];
        errorsCount += 1;
      }

      if (!hasValue(guestsValue)) {
        setFieldError("rsvp_guest_count", "Укажите количество гостей.");
        firstInvalidField = firstInvalidField || guestsInput;
        errorsCount += 1;
      } else {
        var guestsNumber = Number(guestsValue);
        var isInteger = Number.isInteger(guestsNumber);

        if (!isInteger || guestsNumber < 1 || guestsNumber > 10) {
          setFieldError("rsvp_guest_count", "Допустимое количество гостей: от 1 до 10.");
          firstInvalidField = firstInvalidField || guestsInput;
          errorsCount += 1;
        }
      }

      if (hasValue(messageValue) && messageValue.length > 300) {
        setFieldError("rsvp_message", "Сообщение не должно превышать 300 символов.");
        firstInvalidField = firstInvalidField || messageInput;
        errorsCount += 1;
      }

      return {
        isValid: errorsCount === 0,
        firstInvalidField: firstInvalidField,
      };
    };

    [nameInput, surnameInput, guestsInput, companionInput, messageInput].forEach(function (input) {
      if (!input) {
        return;
      }

      input.addEventListener("input", function () {
        clearFieldError(input.name);
        clearStatusMessage();
      });
    });

    attendanceInputs.forEach(function (input) {
      input.addEventListener("change", function () {
        clearFieldError("rsvp_attendance");
        clearStatusMessage();
      });
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      clearAllErrors();

      var validationResult = validateForm();
      if (!validationResult.isValid) {
        setStatusMessage("Пожалуйста, исправьте ошибки в форме и попробуйте снова.", "error");
        if (validationResult.firstInvalidField) {
          validationResult.firstInvalidField.focus();
        }
        return;
      }
      if (!isValidHttpsProxyUrl(telegramProxyUrl) && !isValidFormspreeEndpoint(formspreeEndpoint)) {
        setStatusMessage(
          "Укажите в форме один из вариантов: data-formspree-endpoint (быстрее всего — см. комментарий в HTML) или data-telegram-proxy-url после деплоя Worker.",
          "error"
        );
        return;
      }

      var attendanceField = form.querySelector('[name="rsvp_attendance"]:checked');
      var formData = {
        name: nameInput ? nameInput.value.trim() : "",
        surname: surnameInput ? surnameInput.value.trim() : "",
        attendance: attendanceField ? attendanceField.value : "",
        guests: guestsInput ? guestsInput.value.trim() : "",
        companion: companionInput ? companionInput.value.trim() : "",
        message: messageInput ? messageInput.value.trim() : "",
      };

      if (submitButton) {
        submitButton.disabled = true;
      }

      setStatusMessage("Отправляем…", "");

      sendRsvpAutomatic(formData)
        .then(function () {
          setStatusMessage("Готово! Анкета отправлена.", "success");
          form.reset();
        })
        .catch(function (err) {
          var detail =
            err && err.message
              ? err.message
              : "Не удалось отправить. Попробуйте ещё раз или проверьте настройки в HTML.";
          setStatusMessage(detail, "error");
        })
        .finally(function () {
          if (submitButton) {
            submitButton.disabled = false;
          }
        });
    });
  }

  if (routeButton) {
    var href = routeButton.getAttribute("href");
    if (!href || href === "#") {
      var lat = locationCard && locationCard.dataset.locationLat ? locationCard.dataset.locationLat : DEFAULT_LOCATION.lat;
      var lng = locationCard && locationCard.dataset.locationLng ? locationCard.dataset.locationLng : DEFAULT_LOCATION.lng;
      routeButton.setAttribute("href", "https://yandex.ru/maps/?rtext=~" + encodeURIComponent(lat + "," + lng) + "&rtt=auto");
    }
    routeButton.setAttribute("target", "_blank");
    routeButton.setAttribute("rel", "noopener noreferrer");
  }

  if (countdownContainer) {
    var countdownTarget = countdownContainer.dataset.countdownTarget || DEFAULT_COUNTDOWN_TARGET;
    var timerDays = countdownContainer.querySelector('[data-countdown-unit="days"]');
    var timerHours = countdownContainer.querySelector('[data-countdown-unit="hours"]');
    var timerMinutes = countdownContainer.querySelector('[data-countdown-unit="minutes"]');
    var timerSeconds = countdownContainer.querySelector('[data-countdown-unit="seconds"]');
    var targetDate = new Date(countdownTarget);

    if (!Number.isNaN(targetDate.getTime()) && timerDays && timerHours && timerMinutes && timerSeconds) {
      var countdownIntervalId = null;
      var updateCountdown = function () {
        var now = new Date();
        var difference = targetDate.getTime() - now.getTime();

        if (difference < 0) {
          difference = 0;
        }

        var totalSeconds = Math.floor(difference / 1000);
        var days = Math.floor(totalSeconds / 86400);
        var hours = Math.floor((totalSeconds % 86400) / 3600);
        var minutes = Math.floor((totalSeconds % 3600) / 60);
        var seconds = totalSeconds % 60;

        timerDays.textContent = String(days);
        timerHours.textContent = String(hours);
        timerMinutes.textContent = String(minutes).padStart(2, "0");
        timerSeconds.textContent = String(seconds).padStart(2, "0");
      };

      var stopCountdown = function () {
        if (countdownIntervalId === null) {
          return;
        }
        clearInterval(countdownIntervalId);
        countdownIntervalId = null;
      };

      var startCountdown = function () {
        if (countdownIntervalId !== null) {
          return;
        }
        countdownIntervalId = window.setInterval(updateCountdown, 1000);
      };

      updateCountdown();
      startCountdown();

      document.addEventListener("visibilitychange", function () {
        if (document.hidden) {
          stopCountdown();
          return;
        }
        updateCountdown();
        startCountdown();
      });
    }
  }

  var prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var parallaxSections = Array.prototype.slice.call(document.querySelectorAll("[data-parallax-section]"));

  if (parallaxSections.length > 0 && !prefersReducedMotion.matches && !shouldReduceEffects) {
    var activeParallaxSections = new Set(parallaxSections);
    var isParallaxTicking = false;

    var updateParallax = function () {
      var viewportHeight = window.innerHeight || document.documentElement.clientHeight;

      activeParallaxSections.forEach(function (section) {
        var rect = section.getBoundingClientRect();
        var sectionCenter = rect.top + rect.height / 2;
        var viewportCenter = viewportHeight / 2;
        var rawSpeed = Number(section.dataset.parallaxSpeed);
        var speed = Number.isFinite(rawSpeed) ? rawSpeed : 0.08;
        var clampedSpeed = Math.min(Math.max(speed, 0.03), 0.18);
        var shift = (viewportCenter - sectionCenter) * clampedSpeed;
        var boundedShift = Math.max(Math.min(shift, 24), -24);

        section.style.setProperty("--parallax-shift", boundedShift.toFixed(2) + "px");
      });

      isParallaxTicking = false;
    };

    var requestParallaxTick = function () {
      if (isParallaxTicking) {
        return;
      }

      isParallaxTicking = true;
      window.requestAnimationFrame(updateParallax);
    };

    if ("IntersectionObserver" in window) {
      activeParallaxSections.clear();

      var parallaxObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              activeParallaxSections.add(entry.target);
            } else {
              activeParallaxSections.delete(entry.target);
            }
          });

          requestParallaxTick();
        },
        {
          root: null,
          threshold: 0,
          rootMargin: "25% 0px 25% 0px",
        }
      );

      parallaxSections.forEach(function (section) {
        parallaxObserver.observe(section);
      });
    }

    window.addEventListener("scroll", requestParallaxTick, { passive: true });
    window.addEventListener("resize", requestParallaxTick);
    requestParallaxTick();
  }

  var revealItems = [];
  var pushRevealItems = function (selector, effect) {
    var nodes = document.querySelectorAll(selector);

    nodes.forEach(function (node, index) {
      revealItems.push({
        node: node,
        effect: effect,
        index: index,
      });
    });
  };

  pushRevealItems(".welcome__inner > *", "soft");
  pushRevealItems(".location__panel > *", "up");
  pushRevealItems(".schedule-grid__row", "up");
  pushRevealItems(".countdown__container > *", "soft");
  pushRevealItems(".countdown-timer__item", "up");
  pushRevealItems(".dress-code__intro > *", "fade");
  pushRevealItems(".dress-code-color", "soft");
  pushRevealItems(".important-info .container > *", "fade");
  pushRevealItems(".rsvp__intro > *", "fade");
  pushRevealItems(".rsvp-form", "up");

  if (revealItems.length > 0) {
    if (shouldReduceEffects) {
      revealItems.forEach(function (item) {
        item.node.classList.add("is-visible");
      });
      return;
    }

    revealItems.forEach(function (item) {
      item.node.classList.add("reveal");
      item.node.style.willChange = "opacity, transform";

      if (item.effect === "fade") {
        item.node.classList.add("reveal--fade");
      } else if (item.effect === "soft") {
        item.node.classList.add("reveal--soft");
      }

      item.node.style.transitionDelay = String(item.index * 70) + "ms";
    });

    var showItem = function (element) {
      element.classList.add("is-visible");
      element.style.willChange = "auto";
    };

    if ("IntersectionObserver" in window) {
      var revealObserver = new IntersectionObserver(
        function (entries, observer) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) {
              return;
            }

            showItem(entry.target);
            observer.unobserve(entry.target);
          });
        },
        {
          root: null,
          threshold: 0.2,
          rootMargin: "0px 0px -8% 0px",
        }
      );

      revealItems.forEach(function (item) {
        revealObserver.observe(item.node);
      });
    } else {
      revealItems.forEach(function (item) {
        showItem(item.node);
      });
    }
  }

  (function initDressCodeSlider() {
    var slider = document.querySelector("[data-dress-code-slider]");
    if (!slider) return;
    var track = slider.querySelector(".dress-code-slider__track");
    var slides = slider.querySelectorAll(".dress-code-slider__slide");
    var prevBtn = slider.querySelector("[data-dress-code-slider-prev]");
    var nextBtn = slider.querySelector("[data-dress-code-slider-next]");
    var counter = slider.querySelector("[data-dress-code-slider-counter]");
    var total = slides.length;
    if (!track || total === 0) return;

    var index = 0;

    function goTo(i) {
      index = (i + total) % total;
      track.style.transform = "translateX(" + -index * 100 + "%)";
      if (counter) counter.textContent = index + 1 + " / " + total;
    }

    if (prevBtn) prevBtn.addEventListener("click", function () { goTo(index - 1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { goTo(index + 1); });

    goTo(0);
  })();
});
