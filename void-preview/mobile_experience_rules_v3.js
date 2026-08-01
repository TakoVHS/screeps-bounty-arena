export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function normalizeMobileStick({
  dx = 0,
  dy = 0,
  radius = 1,
  mode = 'direct',
  deadZone = 0.16,
  sensitivity = 0.64,
  curve = 1.45,
  axisLockRatio = 1.9,
} = {}) {
  const safeRadius = Math.max(1, Number(radius) || 1);
  const rawX = clamp(Number(dx) / safeRadius, -1, 1);
  const rawY = clamp(Number(dy) / safeRadius, -1, 1);
  const rawMagnitude = Math.hypot(rawX, rawY);
  const magnitude = Math.min(1, rawMagnitude);
  const knobScale = rawMagnitude > 1 ? 1 / rawMagnitude : 1;
  const knobX = rawX * safeRadius * knobScale;
  const knobY = rawY * safeRadius * knobScale;

  if (magnitude <= deadZone) {
    return { yaw: 0, pitch: 0, knobX, knobY, magnitude: 0 };
  }

  const normalized = clamp((magnitude - deadZone) / Math.max(0.001, 1 - deadZone), 0, 1);
  const response = Math.pow(normalized, curve) * sensitivity;
  const responseFactor = response / Math.max(magnitude, 0.001);
  let yaw = clamp(rawX * responseFactor, -1, 1);
  let pitchAxis = clamp(rawY * responseFactor, -1, 1);

  const absX = Math.abs(rawX);
  const absY = Math.abs(rawY);
  if (absY > absX * axisLockRatio) yaw = 0;
  if (absX > absY * axisLockRatio) pitchAxis = 0;

  const pitch = mode === 'aircraft' ? pitchAxis : -pitchAxis;
  return { yaw, pitch, knobX, knobY, magnitude: response };
}

export function selectBeginnerMission(missions = []) {
  const available = missions.filter((mission) => mission && mission.status === 'available');
  const typeScore = (mission) => {
    if (mission.type === 'courier') return 0;
    if (mission.type === 'bounty' && Number(mission.required || 1) <= 1) return 1;
    if (mission.type === 'mining' && Number(mission.required || 1) <= 2) return 2;
    if (mission.type === 'mining') return 3;
    if (mission.type === 'bounty') return 4;
    return 5;
  };
  return [...available].sort((a, b) =>
    typeScore(a) - typeScore(b)
    || Number(a.required || 1) - Number(b.required || 1)
    || Number(b.reward || 0) - Number(a.reward || 0)
  )[0] || null;
}

export function deriveMobileCoachState({
  isDocked = true,
  activeMissions = [],
  missionBoard = [],
  currentSystemId = 0,
  targetSystemId = 0,
  flightMode = 'docked',
} = {}) {
  const mission = activeMissions[0] || null;

  if (!mission) {
    if (isDocked) {
      const suggested = selectBeginnerMission(missionBoard);
      return {
        phase: 'contract',
        title: 'Сначала выбери цель',
        instruction: suggested
          ? `Лучший старт: ${suggested.title}. Игра сама примет контракт и построит маршрут.`
          : 'Открой MISSIONS и выбери короткую доставку.',
        reason: 'Без контракта это просто свободный полёт. Контракт объясняет, куда лететь, что сделать и сколько заплатят.',
        action: suggested ? 'accept-and-route' : 'open-missions',
        actionLabel: suggested ? 'ВЗЯТЬ КОНТРАКТ И МАРШРУТ' : 'ОТКРЫТЬ MISSIONS',
        mission: suggested,
        steps: [false, false, false, false],
        progress: 0,
      };
    }
    return {
      phase: 'return-without-contract',
      title: 'Сначала вернись на станцию',
      instruction: 'Нажми DOCK, затем возьми контракт. Так следующий полёт будет иметь понятную цель.',
      reason: 'Свободный режим остаётся доступным, но обучение ведёт через короткую оплачиваемую миссию.',
      action: 'dock',
      actionLabel: 'ПОКАЗАТЬ DOCK',
      mission: null,
      steps: [false, false, false, false],
      progress: 0,
    };
  }

  const progress = Math.max(0, Number(mission.progress) || 0);
  const required = Math.max(1, Number(mission.required) || 1);
  const destination = mission.destinationSystemId;
  const atDestination = destination == null || Number(destination) === Number(currentSystemId);
  const routeSelected = destination == null || Number(destination) === Number(targetSystemId);
  const reward = Number(mission.reward || 0);

  if (mission.type === 'bounty' && progress < required) {
    if (isDocked) {
      return {
        phase: 'launch', title: 'Контракт принят: перехват',
        instruction: `Запусти корабль. В полёте ищи красные точки радара: ${progress}/${required}.`,
        reason: `Уничтожь цель, вернись на станцию и получи ${reward} CR.`,
        action: 'launch', actionLabel: 'LAUNCH', mission,
        steps: [true, false, false, false], progress: 0.25,
      };
    }
    return {
      phase: 'objective', title: 'Цель: красная точка радара',
      instruction: `Совмести цель с центром прицела и нажми FIRE. Прогресс ${progress}/${required}.`,
      reason: `После выполнения вернись к станции и нажми DOCK для выплаты ${reward} CR.`,
      action: 'highlight-fire', actionLabel: 'ПОКАЗАТЬ FIRE', mission,
      steps: [true, true, progress >= required, false], progress: 0.58,
    };
  }

  if (mission.type === 'mining' && progress < required) {
    if (isDocked) {
      return {
        phase: 'launch', title: 'Контракт принят: добыча',
        instruction: `Запусти корабль. Серые точки радара — астероиды: ${progress}/${required}.`,
        reason: `Разбей астероид, снизь скорость ниже 230 и подбери контейнер. Награда ${reward} CR.`,
        action: 'launch', actionLabel: 'LAUNCH', mission,
        steps: [true, false, false, false], progress: 0.25,
      };
    }
    return {
      phase: 'objective', title: 'Цель: добыть минералы',
      instruction: `Стреляй по серой точке, затем медленно пройди через контейнер. ${progress}/${required}.`,
      reason: `После сбора вернись на станцию и нажми DOCK для выплаты ${reward} CR.`,
      action: 'highlight-fire', actionLabel: 'ПОКАЗАТЬ FIRE', mission,
      steps: [true, true, progress >= required, false], progress: 0.58,
    };
  }

  if (!atDestination) {
    if (isDocked) {
      return {
        phase: 'launch', title: 'Маршрут построен',
        instruction: 'Нажми LAUNCH. После старта подсказка переключится на JUMP.',
        reason: `Система назначения уже выбрана. После доставки и DOCK ты получишь ${reward} CR.`,
        action: 'launch', actionLabel: 'LAUNCH', mission,
        steps: [true, false, false, false], progress: 0.28,
      };
    }
    if (!routeSelected) {
      return {
        phase: 'route', title: 'Выбери систему контракта',
        instruction: 'Нажми кнопку ниже — навигационный компьютер выберет нужную систему.',
        reason: 'JUMP работает только после выбора правильной системы назначения.',
        action: 'route', actionLabel: 'ВЫБРАТЬ МАРШРУТ', mission,
        steps: [true, true, false, false], progress: 0.45,
      };
    }
    return {
      phase: 'jump', title: 'Следующий шаг: JUMP',
      instruction: 'Маршрут выбран. Нажми JUMP и дождись выхода из гиперпространства.',
      reason: `После прибытия останется подлететь к станции и нажать DOCK. Награда ${reward} CR.`,
      action: 'jump', actionLabel: 'ПОКАЗАТЬ JUMP', mission,
      steps: [true, true, false, false], progress: 0.62,
    };
  }

  if (!isDocked) {
    return {
      phase: flightMode === 'hyperspace' ? 'hyperspace' : 'dock',
      title: flightMode === 'hyperspace' ? 'Прыжок выполняется' : 'Финиш: вернись на станцию',
      instruction: flightMode === 'hyperspace'
        ? 'Не нажимай другие кнопки — дождись прибытия.'
        : 'Найди голубую точку станции, подлети ближе и нажми DOCK.',
      reason: `Именно DOCK сдаёт контракт и начисляет ${reward} CR.`,
      action: flightMode === 'hyperspace' ? 'wait' : 'dock',
      actionLabel: flightMode === 'hyperspace' ? 'ПРЫЖОК…' : 'ПОКАЗАТЬ DOCK',
      mission,
      steps: [true, true, true, false], progress: 0.84,
    };
  }

  return {
    phase: 'reward',
    title: 'Проверь начисление награды',
    instruction: 'Контракт должен исчезнуть из активных, а баланс кредитов — увеличиться.',
    reason: `Ожидаемая выплата: ${reward} CR. После этого можно взять следующий контракт.`,
    action: 'open-missions', actionLabel: 'СЛЕДУЮЩИЙ КОНТРАКТ', mission,
    steps: [true, true, true, true], progress: 1,
  };
}
