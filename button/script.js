function button(event) {
    const target = event?.currentTarget || event?.target;
    if (!target) return;
    party.confetti(target, {
        count: party.range(10, 20),
        angle: party.range(0, 360),
        spread: 180,
        startVelocity: party.range(50, 250),
        gravity: 0,
        lifetime: party.range(1, 4),
        size: party.range(18, 28),
        colors: ["#29aeff", "#ffffff"],
        shapes: () => ({
            type: "text",
            text: Math.floor(Math.random() * 100) < 6 ? "若林" : "若村",
        }),
    });
}