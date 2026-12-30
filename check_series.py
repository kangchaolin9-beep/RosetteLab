"""Check the default fixture with closed-form rectangular rosette equations."""
import csv
import math
from pathlib import Path

base = Path(__file__).resolve().parent


def read(name):
    with (base / name).open(encoding="utf-8") as f:
        return list(csv.DictReader(f))


def check(row):
    t, a, b, c, d = [float(row[k]) for k in ("time_s", "A_ue", "B_ue", "C_ue", "D_ue")]
    # Diagonalize the strain tensor before converting principal strains to stresses.
    mean = (a+c)/2
    radius = math.hypot((a-c)/2, b-mean)
    theta = math.atan2(2*b-a-c, a-c)/2
    e1, e2 = (mean+radius)*1e-6, (mean-radius)*1e-6
    high = 200000*(e1+0.3*e2)/0.91
    low = 200000*(e2+0.3*e1)/0.91
    cx, cy = math.cos(theta), math.sin(theta)
    sx = high*cx**2+low*cy**2
    sy = high*cy**2+low*cx**2
    tau = (high-low)*cx*cy
    vm = math.sqrt((high**2+low**2+(high-low)**2)/2)
    res = d-(a-b+c)
    expected = dict(ex_ue=a, ey_ue=c, gamma_xy_ue=2*b-a-c, sx_MPa=sx, sy_MPa=sy,
                    tau_xy_MPa=tau, high_MPa=high, low_MPa=low, vm_MPa=vm,
                    theta_deg=math.degrees(theta), pred_D_ue=a-b+c, residual_ue=res,
                    bound_ue=20, outside_bound=int(abs(res)>20))
    for key, value in expected.items():
        if not math.isclose(float(row[key]), value, abs_tol=1e-7):
            raise ValueError((t, key, row[key], value))
    return t, vm, res


if __name__ == "__main__":
    source, results = read("sample-load.csv"), read("results.csv")
    assert len(source) == len(results) == 121
    for raw, reconstructed in zip(source, results):
        assert all(float(reconstructed[k]) == float(v) for k, v in raw.items())
    verified = [check(row) for row in results]
    assert max(verified, key=lambda s: s[1])[0] == 4.6
    assert max(verified, key=lambda s: abs(s[2]))[0] == 8.7
    assert [t for t, _, res in verified if abs(res)>20] == [8.3, 8.4, 8.5, 8.6, 8.7]
    print("Verified 121 records with a principal-strain calculation, 5 D checks outside the bound.")
