"""Convert official g170 model format v8 to ONNX with batched inference. Requires numpy, onnx."""
import gzip
import hashlib
from pathlib import Path
import sys

import numpy as np
import onnx
from onnx import helper as h, numpy_helper

networks = {
    "8109259571bc0ef04375c81723b09e482bb16821ecbdf3cfd4160dc869b5d15d": "b20",
    "f57fddf4672364d385d6ab177364ab819810d1123e229cb2649c4f337a2160b1": "b6",
    "1a8e05a4ea3fca20dab79410cbb566c760767fcdd2fa0b701cfe259a84cc8b04": "b10",
    "1579a64e6190c3a8d73eeb96feb4dee1879f9e5e114279b15d6c56dbab3b0f78": "b15",
}
source = Path(sys.argv[1])
model = networks[hashlib.sha256(source.read_bytes()).hexdigest()]
stream = gzip.open(source)
nodes, weights = [], []


def token():
    return stream.readline().decode().strip()


def number():
    return int(token())


def tensor(*dims):
    assert stream.read(5) == b"@BIN@"
    data = np.frombuffer(stream.read(4 * int(np.prod(dims))), dtype="<f4")
    assert stream.read(1) == b"\n"
    return data.reshape(dims)


def op(kind, *args, **attrs):
    names = []
    for a in args:
        if isinstance(a, str):
            names.append(a)
        else:
            key = f"w{len(weights)}"
            weights.append(numpy_helper.from_array(np.asarray(a), key))
            names.append(key)
    name = f"x{len(nodes)}"
    nodes.append(h.make_node(kind, names, [name], **attrs))
    return name


def conv(x):
    token()
    height, width, inputs, outputs = [number() for _ in range(4)]
    assert number() == number() == 1
    kernel = tensor(height, width, inputs, outputs).transpose(3, 2, 0, 1)
    return op("Conv", x, kernel, kernel_shape=[height,width], strides=[1,1], dilations=[1,1], pads=[height // 2, width // 2] * 2)


def activate(x):
    token()
    n, epsilon, scale, bias = number(), float(token()), number(), number()
    mean, variance = tensor(n), tensor(n)
    gain = tensor(n) if scale else np.ones(n, np.float32)
    offset = tensor(n) if bias else np.zeros(n, np.float32)
    token()
    return op("Relu", op("BatchNormalization", x, gain, offset, mean, variance, epsilon=epsilon))


def linear(x, bias=False):
    token()
    y = op("MatMul", x, tensor(number(), number()))
    if bias:
        token()
        y = op("Add", y, tensor(number()))
    return y


def broadcast(x):
    return op("Reshape", linear(x), np.array([0, -1, 1, 1], dtype=np.int64))


def pool(x, value=False):
    mean = op("GlobalAveragePool", x)
    third = op("Mul", mean, "quadratic") if value else op("GlobalMaxPool", x)
    return op("Flatten", op("Concat", mean, op("Mul", mean, "size"), third, axis=1))


def branch(x):
    local = conv(x)
    global_features = pool(activate(conv(x)))
    return op("Add", local, broadcast(global_features)), global_features


print(token())
assert [number(), number(), number(), token()] == [8, 22, 19, "trunk"]
blocks = number()
for _ in range(5):
    number()
x = op("Add", conv("board"), broadcast("rules"))
for _ in range(blocks):
    block = token()
    token()
    a = activate(x)
    mid = branch(a)[0] if block == "gpool_block" else conv(a)
    x = op("Add", x, conv(activate(mid)))
x = activate(x)
assert token() == "policyhead"
p, g = branch(x)
policy = op("Concat", op("Flatten", conv(activate(p))), linear(g), axis=1)
assert token() == "valuehead"
v = activate(conv(x))
hidden = linear(pool(v, True), True)
token()
hidden = op("Relu", hidden)
win = op("Softmax", linear(hidden, True), axis=1)
score = linear(hidden, True)
ownership = op("Tanh", conv(v))
assert not stream.read().strip()


def info(name, *shape):
    return h.make_tensor_value_info(name, onnx.TensorProto.FLOAT, ["batch" if name not in ("size", "quadratic") else 1, *shape])


inputs = [info("board", 22, "n", "n"), info("rules", 19), info("size"), info("quadratic")]
outputs = []
for key, data, shape in [("policy", policy, ["moves"]), ("win", win, [3]),
                         ("score", score, [4]), ("ownership", ownership, [1, "n", "n"])]:
    nodes.append(h.make_node("Identity", [data], [key]))
    outputs.append(info(key, *shape))
graph = h.make_graph(nodes, model, inputs, outputs, weights)
net = h.make_model(graph, opset_imports=[h.make_opsetid("", 13)], ir_version=8)
onnx.checker.check_model(net)
onnx.save(net, "public/ai/g170-" + model + "-v2.onnx")
