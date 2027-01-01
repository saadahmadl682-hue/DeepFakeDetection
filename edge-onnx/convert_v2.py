# Makes cnn_v2.onnx from model.keras. head.onnx stays the same. Needs TensorFlow 2.20, keras 3.10, tf2onnx.
# Output 1 "features_app":  no final ReLU. This is what model.predict() really computes in the local app
#                           (TensorFlow's graph optimizer drops that ReLU).
# Output 2 "features_relu": with the final ReLU, as the architecture is written.
import os
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"
import keras, tensorflow as tf, tf2onnx, onnx

inc = keras.models.load_model("model.keras", compile=False).layers[0].layer

def branches(t):
    layer = t._keras_history.operation
    if isinstance(layer, keras.layers.Concatenate):
        return [b for i in layer.input for b in branches(i)]
    return [layer]

raw = keras.Model(inc.input, [a.input for a in branches(inc.output)])

@tf.function(input_signature=[tf.TensorSpec((None, 224, 224, 3), tf.float32, name="frames")])
def cnn(x):
    y = raw(x, training=False)
    return (tf.concat([tf.reduce_mean(p, [1, 2]) for p in y], -1),
            tf.concat([tf.reduce_mean(tf.nn.relu(p), [1, 2]) for p in y], -1))

m, _ = tf2onnx.convert.from_function(cnn, input_signature=cnn.input_signature, opset=17)
for old, new in zip([o.name for o in m.graph.output], ["features_app", "features_relu"]):
    m.graph.node.add(op_type="Identity", input=[old], output=[new], name=new)
    next(o for o in m.graph.output if o.name == old).name = new
onnx.checker.check_model(m)
onnx.save(m, "cnn_v2.onnx")
print("Saved cnn_v2.onnx", os.path.getsize("cnn_v2.onnx"))
